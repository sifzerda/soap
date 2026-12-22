use super::{
    adware,
    exclusions::{Exclusions, Rule},
    startup_sources,
};
use crate::error::{AppError, AppResult, blocking, maintenance};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Deserialize)]
struct Action {
    name: String,
    target: String,
    enabled: bool,
}

#[derive(Deserialize)]
struct Tasks {
    tasks: usize,
    partial: bool,
    unsupported: usize,
    items: Vec<Action>,
}

#[derive(Serialize)]
struct Launch {
    name: String,
    source: &'static str,
    enabled: Option<bool>,
    path: Option<String>,
    state: &'static str,
    indicator: Option<&'static str>,
    reasons: Vec<&'static str>,
}

#[derive(Default, Serialize)]
pub struct Report {
    items: Vec<Launch>,
    partial: bool,
    excluded: usize,
    tasks: usize,
    unsupported: usize,
    unavailable: bool,
}

fn assess(
    name: &str,
    path: Option<&str>,
    state: &str,
) -> (Option<&'static str>, Vec<&'static str>) {
    let mut reasons = Vec::new();
    if state == "Missing" {
        reasons.push("The local executable was missing when checked. This may be a stale entry.");
    }
    let mut indicator = adware::lookup(name.rsplit('\\').next().unwrap_or(name), "Application");
    if let Some(path) = path {
        let mut parts = path.rsplit('\\');
        let file = parts.next().unwrap_or_default();
        if let Some(stem) = file.get(..file.len().saturating_sub(4)) {
            indicator = indicator.or_else(|| adware::lookup(stem, "Application"));
        }
        if state == "Found" {
            let mut temp = false;
            let mut downloads = false;
            for part in parts {
                temp |= part.eq_ignore_ascii_case("temp") || part.eq_ignore_ascii_case("tmp");
                downloads |= part.eq_ignore_ascii_case("downloads");
            }
            if temp {
                reasons.push("Launches from a folder named Temp or Tmp. Verify that the location is intentional.");
            }
            if downloads {
                reasons.push("Launches from a Downloads folder. Verify the publisher and installation location.");
            }
        }
    }
    if indicator.is_some() {
        reasons.push("A name matches the offline catalogue. Verify the product before acting.");
    }
    (indicator, reasons)
}

#[cfg(windows)]
fn target(value: &str) -> Option<String> {
    let raw = value.trim();
    let raw = raw
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix('"'))
        .unwrap_or(raw);
    if raw.contains('"') || raw.len() > 1024 {
        return None;
    }
    let expanded = if let Some(stripped) = raw.strip_prefix('%') {
        let (key, rest) = stripped.split_once('%')?;
        if ![
            "SystemRoot",
            "windir",
            "ProgramFiles",
            "ProgramFiles(x86)",
            "ProgramData",
        ]
        .iter()
        .any(|k| k.eq_ignore_ascii_case(key))
            || !rest.starts_with('\\')
        {
            return None;
        }
        format!("{}{rest}", std::env::var(key).ok()?)
    } else {
        raw.to_owned()
    };
    startup_sources::executable(&format!("\"{expanded}\""))
}

#[cfg(windows)]
impl Report {
    fn add(&mut self, name: String, source: &'static str, enabled: Option<bool>, path: Option<String>, rules: &Exclusions,) {
        if let Some(p) = path.as_deref().map(Path::new)
            && (rules.file(p) || rules.under_folder(p))
        {
            self.excluded += 1;
            return;
        }
        let state = path
            .as_deref()
            .map_or("Unknown", startup_sources::native::status);
        let (indicator, reasons) = assess(&name, path.as_deref(), state);
        self.items.push(Launch {
            name: adware::label(&name),
            source,
            enabled,
            path,
            state,
            indicator,
            reasons,
        });
    }
}

#[cfg(windows)]
fn tasks() -> Option<Tasks> {
    use std::{
        ffi::OsString,
        io::Read,
        os::windows::{ffi::OsStringExt, process::CommandExt},
        path::PathBuf,
        process::{Command, Stdio},
        thread,
        time::{Duration, Instant},
    };
    use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;
    let mut buf = [0u16; 512];
    // Windows receives the full buffer length. Reject failure and truncation.
    let len = unsafe { GetSystemDirectoryW(buf.as_mut_ptr(), buf.len() as u32) } as usize;
    if len == 0 || len >= buf.len() {
        return None;
    }
    let system = PathBuf::from(OsString::from_wide(&buf[..len]));
    if !system.is_absolute() {
        return None;
    }
    let ps = system.join(r"WindowsPowerShell\v1.0");
    let mut child = Command::new(ps.join("powershell.exe"))
        .current_dir(&system)
        .env("PSModulePath", ps.join("Modules"))
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            include_str!("read_tasks.ps1"),
        ])
        .creation_flags(0x08000000)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .stdout(Stdio::piped())
        .spawn()
        .ok()?;
    let pipe = child.stdout.take()?;
    const MAX: u64 = 4 * 1024 * 1024;
    let read = thread::spawn(move || {
        let mut output = Vec::new();
        pipe.take(MAX + 1).read_to_end(&mut output).ok()?;
        (output.len() as u64 <= MAX).then_some(output)
    });
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => break,
            Ok(Some(_)) => return None,
            Ok(None) if start.elapsed() < Duration::from_secs(20) => {
                thread::sleep(Duration::from_millis(80))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    }
    let data = read.join().ok()??;
    let result: Tasks = serde_json::from_slice(&data).ok()?;
    (result.items.len() <= 2048 && result.tasks <= 2048).then_some(result)
}

#[tauri::command]
pub async fn review_launches(exclusions: Vec<Rule>) -> AppResult<Report> {
    #[cfg(windows)]
    {
        blocking(move || {
            let _guard =
                maintenance("Finish the current scan or maintenance before reviewing startup.")?;
            let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
            let startup = startup_sources::native::inspect(false);
            let mut report = Report {
                partial: startup.partial,
                ..Report::default()
            };
            for item in startup.items {
                report.add(item.name, item.source, None, item.path, &rules);
            }
            if let Some(batch) = tasks() {
                report.tasks = batch.tasks;
                report.partial |= batch.partial;
                report.unsupported = batch.unsupported;
                for action in batch.items {
                    report.add(
                        action.name,
                        "Scheduled task",
                        Some(action.enabled),
                        target(&action.target),
                        &rules,
                    );
                }
            } else {
                report.unavailable = true;
            }
            report
                .items
                .sort_by_key(|item| std::cmp::Reverse(item.reasons.len()));
            Ok(report)
        })
        .await
    }
    #[cfg(not(windows))]
    {
        let _ = exclusions;
        Err(AppError::Invalid("Startup review requires Windows."))
    }
}

#[cfg(test)]
#[path = "../../tests/suite/launches.rs"]
mod tests;
