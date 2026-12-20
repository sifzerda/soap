// Stop only a process created by this app. Port ownership and PID guesses are never used to terminate a process.
use super::{client, updates};
use std::{
    fs, io,
    path::Path,
    process::{Child, Command, Stdio},
    sync::{
        Mutex, MutexGuard,
        atomic::{AtomicU64, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

pub const EXE: &str = r"C:\Program Files\ClamAV\clamd.exe";
static ENGINE: Mutex<Manager> = Mutex::new(Manager {
    child: None,
    touched: None,
    exiting: false,
    starting: false,
});
static IDLE_SECONDS: AtomicU64 = AtomicU64::new(600);

struct Manager {
    child: Option<Child>,
    touched: Option<Instant>,
    exiting: bool,
    starting: bool,
}

impl Manager {
    fn reap(&mut self) -> io::Result<()> {
        if let Some(child) = self.child.as_mut() {
            if child.try_wait()?.is_some() {
                self.child = None;
                self.touched = None;
            }
        }
        Ok(())
    }

    fn stop(&mut self) -> io::Result<()> {
        self.reap()?;
        if let Some(child) = self.child.as_mut() {
            child.kill()?;
            child.wait()?;
            self.child = None;
        }
        self.touched = None;
        Ok(())
    }

    fn expired(&self, seconds: u64) -> bool {
        seconds != 0
            && self.child.is_some()
            && !self.starting
            && self
                .touched
                .is_some_and(|t| t.elapsed() >= Duration::from_secs(seconds))
    }
}

fn lock() -> MutexGuard<'static, Manager> {
    ENGINE.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn snapshot() -> (Option<u32>, bool) {
    let mut engine = lock();
    let _ = engine.reap();
    (engine.child.as_ref().map(Child::id), engine.starting)
}

pub fn configure(minutes: u64) -> Result<(), String> {
    if !matches!(minutes, 0 | 5 | 10 | 15 | 30 | 60) {
        return Err("Unsupported idle interval.".into());
    }
    IDLE_SECONDS.store(minutes * 60, Ordering::Release);
    Ok(())
}

// Keep maintenance locked during scans and updates. Begin the idle countdown on completion.
pub struct Activity;
impl Drop for Activity {
    fn drop(&mut self) {
        let mut engine = lock();
        if engine.child.is_some() {
            engine.touched = Some(Instant::now());
        }
    }
}

pub fn start_idle_timer() {
    thread::spawn(|| {
        loop {
            thread::sleep(Duration::from_secs(5));
            if let Ok(_activity) = crate::MAINTENANCE.try_lock() {
                let mut engine = lock();
                if engine.exiting {
                    break;
                }
                if engine.expired(IDLE_SECONDS.load(Ordering::Acquire)) {
                    if engine.stop().is_err() {
                        tracing::warn!(name: "idle_shutdown_failed", target: "soap", "");
                    }
                }
            }
        }
    });
}

pub fn exit() {
    let mut engine = lock();
    engine.exiting = true;
    if engine.stop().is_err() {
        tracing::warn!(name: "engine_shutdown_failed", target: "soap", "");
    }
}

pub fn stop() -> Result<(), String> {
    lock().stop().map_err(|e| e.to_string())
}

fn check_config(text: &str) -> Result<(), String> {
    let mut addr = Vec::new();
    let mut port = Vec::new();
    let mut foreground = Vec::new();
    for line in text.lines() {
        let mut words = line.split_whitespace();
        let key = words.next().unwrap_or_default().to_ascii_lowercase();
        let value = words.next().unwrap_or_default();
        match key.as_str() {
            "tcpaddr" => addr.push(value),
            "tcpsocket" => port.push(value),
            "foreground" => foreground.push(value),
            "include" => return Err("Use a standalone clamd.conf without includes.".into()),
            _ => {}
        }
    }
    if addr != ["127.0.0.1"] || port != ["3310"] || foreground != ["yes"] {
        return Err(
            "Check clamd.conf. Soap requires TCPAddr 127.0.0.1, TCPSocket 3310 and Foreground yes."
                .into(),
        );
    }
    Ok(())
}

fn spawn() -> Result<Child, String> {
    let root = updates::root()?;
    let config = root.join("clamd.conf");
    if !Path::new(EXE).is_file() {
        return Err(format!("Missing {EXE}. Check the ClamAV installation."));
    }
    let text = fs::read_to_string(&config).map_err(|e| format!("{}: {e}", config.display()))?;
    check_config(&text)?;
    let mut cmd = Command::new(EXE);
    cmd.arg(format!("--config-file={}", config.display()))
        .current_dir(Path::new(EXE).parent().unwrap())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd.spawn()
        .map_err(|e| format!("Could not launch clamd: {e}"))
}

fn ready() -> bool {
    client::ping().and_then(|_| client::version()).is_ok()
}

// Caller holds MAINTENANCE, so another start, stop, update or idle timeout cannot interfere.
pub fn ensure(cancelled: impl Fn() -> bool) -> Result<(), String> {
    if ready() {
        return Ok(());
    }
    if cancelled() {
        return Err("Startup cancelled.".into());
    }
    if client::connect().is_ok() {
        return Err("Local port 3310 is busy. No new engine was started.".into());
    }
    {
        let mut engine = lock();
        engine.reap().map_err(|e| e.to_string())?;
        if engine.exiting {
            return Err("Soap is closing.".into());
        }
        if engine.child.is_some() {
            return Err(
                "The managed engine is unresponsive. Stop and start it in Settings.".into(),
            );
        }
        engine.child = Some(spawn()?);
        engine.starting = true;
    }
    let start = Instant::now();
    let outcome = loop {
        if cancelled() {
            break Err("Startup cancelled.".to_string());
        }
        if snapshot().0.is_none() {
            break Err(
                "ClamAV exited during startup. Check the definitions and logs\\clamd.log."
                    .to_string(),
            );
        }
        if ready() {
            break Ok(());
        }
        if start.elapsed() >= Duration::from_secs(120) {
            break Err("ClamAV startup timed out. Check logs\\clamd.log.".to_string());
        }
        thread::sleep(Duration::from_millis(500));
    };
    let mut engine = lock();
    engine.starting = false;
    if outcome.is_err() {
        engine.stop().map_err(|e| e.to_string())?;
    } else {
        engine.touched = Some(Instant::now());
    }
    outcome
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn config_requires_foreground_and_local_access() {
        let s = "Foreground yes\nTCPAddr 127.0.0.1\nTCPSocket 3310";
        assert!(check_config(s).is_ok());
        assert!(check_config(&s.replace("yes", "no")).is_err());
        assert!(check_config(&format!("{s}\nTCPAddr 0.0.0.0")).is_err());
        assert!(check_config(&s.replace("3310", "3333")).is_err());
    }
    #[test]
    fn stop_only_affects_owned_child() {
        let launch = || {
            Command::new(std::env::current_exe().unwrap())
                .args(["--ignored", "--exact", "clamav::lifecycle::tests::sleeper"])
                .stdout(Stdio::null())
                .spawn()
                .unwrap()
        };
        let mut other = launch();
        let mut m = Manager {
            child: Some(launch()),
            starting: false,
            exiting: false,
            touched: Some(Instant::now() - Duration::from_secs(65)),
        };
        assert!(m.expired(60));
        assert!(!m.expired(0));
        assert!(!m.expired(600));
        m.starting = true;
        assert!(!m.expired(60));
        m.stop().unwrap();
        m.stop().unwrap();
        assert!(m.child.is_none());
        assert!(other.try_wait().unwrap().is_none());
        other.kill().unwrap();
        other.wait().unwrap();
    }
    #[test]
    #[ignore]
    fn sleeper() {
        thread::sleep(Duration::from_secs(10));
    }
}
