#[derive(serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Operation {
    Status,
    Apply,
    Remove,
}

#[derive(serde::Deserialize, serde::Serialize)]
#[serde(deny_unknown_fields)]
pub struct Slot {
    day: i8,
    date: u8,
    hour: u8,
    minute: u8,
}

fn valid(rows: &[Slot]) -> bool {
    (1..=48).contains(&rows.len()) && rows.iter().all(|r| {
        r.hour < 24 && r.minute < 60 && match r.day {
            -2 => r.date <= 31,
            -1..=6 => r.date == 0,
            _ => false,
        }
    })
}

#[tauri::command]
pub async fn schedule_task(operation: Operation, rows: Vec<Slot>) -> Result<String, String> {
    if matches!(operation, Operation::Apply) && !valid(&rows) {
        return Err("Choose 1 to 48 valid trigger times.".into());
    }
    if !matches!(operation, Operation::Apply) && !rows.is_empty() {
        return Err("Only apply accepts schedule times.".into());
    }
    if !cfg!(windows) || cfg!(debug_assertions) {
        return Err("Open the installed Windows release to manage tasks.".into());
    }
    tauri::async_runtime::spawn_blocking(move || run(operation, rows))
        .await.map_err(|e| e.to_string())?
}

fn run(operation: Operation, rows: Vec<Slot>) -> Result<String, String> {
    let mode = match operation {
        Operation::Status => "status",
        Operation::Apply => "apply",
        Operation::Remove => "remove",
    };
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    if !exe.file_name().and_then(|s| s.to_str()).is_some_and(|s| s.eq_ignore_ascii_case("soap.exe"))
        || exe.to_string_lossy().as_bytes().get(1) != Some(&b':')
        || exe.to_string_lossy().contains('%')
    {
        return Err("A local Soap.exe installation is required.".into());
    }
    let shell = std::path::PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows path unavailable")?)
        .join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
    let mut command = std::process::Command::new(shell);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let output = command.args(["-NoProfile", "-NonInteractive", "-Command", include_str!("scheduler.ps1")])
        .env("SOAP_OPERATION", mode)
        .env("SOAP_PRODUCT", if cfg!(feature = "combined") { "Combined" } else { "Shield" })
        .env("SOAP_EXE", exe)
        .env("SOAP_TIMES", serde_json::to_string(&rows).map_err(|e| e.to_string())?)
        .output().map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().chars().take(500).collect());
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

#[cfg(test)]
#[path = "../tests/suite/scheduler.rs"]
mod tests;
