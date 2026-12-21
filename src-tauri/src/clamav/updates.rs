use serde::Serialize;
use std::{
    fs,
    io::{self, Read},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

pub(super) const EXE: &str = r"C:\Program Files\ClamAV\freshclam.exe";

#[derive(Default, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Definitions {
    pub databases: Vec<Database>,
    pub invalid: Vec<String>,
    pub bytes: u64,
    pub daily: Option<u64>,
    pub built: Option<u64>,
    pub missing: Vec<String>,
    pub ready: bool,
}

#[derive(Debug, Serialize)]
pub struct Database {
    name: String,
    pub(crate) file: String,
    version: u64,
    built: u64,
    signatures: u32,
}

pub fn root() -> Result<PathBuf, String> {
    std::env::var_os("LOCALAPPDATA")
        .map(|p| PathBuf::from(p).join("Soap").join("ClamAV"))
        .ok_or_else(|| "Windows LocalAppData is unavailable.".to_string())
}

fn header(path: &Path) -> Option<(u64, u64, u32)> {
    let mut block = [0u8; 512];
    fs::File::open(path).ok()?.read_exact(&mut block).ok()?;
    let parts: Vec<_> = std::str::from_utf8(&block)
        .ok()?
        .trim_matches([' ', '\0', '\r', '\n'])
        .split(':')
        .collect();
    if parts.first() != Some(&"ClamAV-VDB") {
        return None;
    }
    let version = parts.get(2)?.parse::<u64>().ok()?;
    let epoch = parts.get(8)?.trim().parse::<u64>().ok()?;
    if version == 0 || epoch == 0 || epoch > 253402300799 {
        return None;
    }
    Some((version, epoch * 1000, parts.get(3)?.parse().ok()?))
}

pub fn inspect(root: &Path) -> Result<Definitions, String> {
    let folder = root.join("database");
    let mut result = Definitions {
        ready: Path::new(EXE).is_file() && root.join("freshclam.conf").is_file(),
        ..Default::default()
    };
    for name in ["main", "daily", "bytecode"] {
        let mut best = None;
        for ext in ["cvd", "cld"] {
            let path = folder.join(format!("{name}.{ext}"));
            match fs::symlink_metadata(&path) {
                Ok(m) if m.is_file() && m.len() > 512 => result.bytes += m.len(),
                Ok(m) => {
                    if m.is_file() {
                        result.bytes += m.len();
                    }
                    result.invalid.push(format!("{name}.{ext}"));
                    continue;
                }
                Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e.to_string()),
                _ => continue,
            }
            if let Some((version, built, count)) = header(&path) {
                best = best.max(Some((version, built, count, ext)));
            } else {
                result.invalid.push(format!("{name}.{ext}"));
            }
        }
        if best.is_none() {
            result.missing.push(name.to_string());
        }
        if let Some((version, built, signatures, ext)) = best {
            result.databases.push(Database {
                name: name.into(),
                file: format!("{name}.{ext}"),
                version,
                built,
                signatures,
            });
            if name == "daily" {
                result.daily = Some(version);
                result.built = Some(built);
            }
        }
    }
    Ok(result)
}

pub fn fingerprint(root: &Path) -> Result<String, String> {
    use sha2::{Digest, Sha256};
    let info = inspect(root)?;
    if !info.invalid.is_empty() || !info.missing.is_empty() {
        return Err("Missing or malformed databases. Check FreshClam logs.".into());
    }
    let mut hash = Sha256::new();
    let mut buffer = vec![0u8; 128 * 1024];
    for db in info.databases {
        let mut file =
            fs::File::open(root.join("database").join(&db.file)).map_err(|e| e.to_string())?;
        hash.update(db.file.as_bytes());
        hash.update(
            file.metadata()
                .map_err(|e| e.to_string())?
                .len()
                .to_le_bytes(),
        );
        loop {
            let n = file.read(&mut buffer).map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            hash.update(&buffer[..n]);
        }
    }
    Ok(hex::encode(hash.finalize()))
}

fn run(root: &Path) -> Result<(), String> {
    if !Path::new(EXE).is_file() {
        return Err(format!("FreshClam was not found at {EXE}"));
    }
    let config = root.join("freshclam.conf");
    if !config.is_file() {
        return Err(format!("Missing {}", config.display()));
    }
    let mut command = Command::new(EXE);
    command
        .arg(format!("--config-file={}", config.display()))
        .current_dir(root)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let mut child = command.spawn().map_err(|e| e.to_string())?;
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => return Ok(()),
            Ok(Some(status)) => {
                return Err(format!(
                    "FreshClam exited with {status}. Check logs\\freshclam.log for errors or a retry time."
                ));
            }
            Ok(None) if start.elapsed() < Duration::from_secs(900) => {
                thread::sleep(Duration::from_millis(300))
            }
            other => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(other.err().map(|e| e.to_string()).unwrap_or_else(|| {
                    "FreshClam exceeded 15 minutes. Check the log before retrying.".into()
                }));
            }
        }
    }
}

fn reload(expected: u64) -> String {
    match super::client::send_command("nRELOAD\n") {
        Ok(reply) if reply == "RELOADING" => {}
        Ok(reply) => {
            return format!(
                "Reload not confirmed ({reply}). Restart clamd to load the definitions."
            );
        }
        Err(e) => return format!("Reload unavailable ({e}). Start or restart clamd."),
    }
    for _ in 0..20 {
        thread::sleep(Duration::from_secs(1));
        match super::client::version() {
            Ok(v) if v.split('/').nth(1).and_then(|n| n.parse::<u64>().ok()) == Some(expected) => {
                return format!("Reload requested. ClamAV reports daily version {expected}.");
            }
            Err(_) => break,
            _ => {}
        }
    }
    "Reload requested. Version still unconfirmed. Refresh the engine status in a minute.".into()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    definitions: Definitions,
    changed: bool,
    fingerprint: String,
    message: String,
}

pub fn update(notify: impl Fn(&str)) -> Result<Outcome, String> {
    let root = root()?;
    let before = inspect(&root)?;
    notify("Checking for updates and downloading definitions…");
    run(&root)?;
    notify("Reading installed database headers…");
    let definitions = inspect(&root)?;
    if !definitions.missing.is_empty() {
        return Err(format!(
            "FreshClam finished, but these database headers are missing or unreadable: {}",
            definitions.missing.join(", ")
        ));
    }
    let expected = definitions.daily.ok_or("Daily database unavailable.")?;
    let changed = before.daily != definitions.daily;
    notify("Recording database checksums…");
    let fingerprint = fingerprint(&root)?;
    notify("Requesting a reload and checking the engine version…");
    Ok(Outcome {
        definitions,
        changed,
        fingerprint,
        message: reload(expected),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_local_versions_and_rejects_truncated_headers() {
        let root = std::env::temp_dir().join(format!(
            "soap7d-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let dir = root.join("database");
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(inspect(&root).unwrap().missing.len(), 3);
        for (file, v) in [("daily.cld", 12), ("daily.cvd", 11), ("main.cvd", 2)] {
            let line = format!("ClamAV-VDB:date:{v}:1:1:hash:sig:builder:1700000000");
            fs::write(dir.join(file), format!("{line:<512}x")).unwrap();
        }
        fs::write(dir.join("bytecode.cvd"), "bad").unwrap();
        let result = inspect(&root).unwrap();
        assert_eq!(result.daily, Some(12));
        assert_eq!(result.bytes, 1542);
        assert_eq!(result.built, Some(1700000000000));
        assert_eq!(result.missing, vec!["bytecode"]);
        fs::remove_dir_all(root).unwrap();
    }
}

#[cfg(test)]
#[path = "../../tests/suite/definitions.rs"]
mod definition_tests;
