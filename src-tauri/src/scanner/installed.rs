use super::{AppError, AppResult, Serialize};

#[derive(Serialize, PartialEq)]
struct Program {
    name: String,
    publisher: String,
    version: String,
    scope: &'static str,
    bytes: Option<u64>,
    date: String,
    product: Option<String>,
}

#[derive(Default, Serialize)]
pub struct Report {
    items: Vec<Program>,
    partial: bool,
}

#[cfg(any(windows, test))]
fn product_code(value: &str) -> bool {
    value.len() == 38 && value.bytes().enumerate().all(|(i,c)| match i {
        0 => c == b'{',
        37 => c == b'}',
        9 | 14 | 19 | 24 => c == b'-',
        _ => c.is_ascii_hexdigit(),
    })
}

#[cfg(any(windows, test))]
fn settings_only(name: &str, publisher: &str) -> bool {
    let vendor = publisher.trim().to_ascii_lowercase();
    let label = name.trim().to_ascii_lowercase();
    vendor.is_empty() || vendor.contains("microsoft")
        || label.starts_with("windows ") || label.starts_with("microsoft ")
        || ["runtime", "redistributable", "driver", "service pack", "security update",
            "windows sdk", "webview2", ".net framework"].iter().any(|part| label.contains(*part))
        || matches!(label.as_str(), "soap" | "soap shield" | "soap spritz" | "windows")
}

#[cfg(windows)]
mod native {
    use super::*;
    use std::{io::ErrorKind, os::windows::ffi::OsStringExt, path::PathBuf, process::Command};
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
    use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;
    use winreg::{RegKey, enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE}};

    const MAIN: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";
    const WOW: &str = r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall";

    fn text(key: &RegKey, field: &str) -> String {
        key.get_value::<String,_>(field).unwrap_or_default().trim().chars()
            .filter(|c| !c.is_control() && !matches!(*c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}'))
            .take(256).collect()
    }

    fn read(key: &RegKey, id: &str, machine: bool) -> Option<Program> {
        let name = text(key, "DisplayName");
        let publisher = text(key, "Publisher");
        let component_clear = match key.get_value::<u32,_>("SystemComponent") {
            Ok(0) => true,
            Ok(_) => return None,
            Err(error) => error.kind() == ErrorKind::NotFound,
        };
        if name.is_empty() { return None; }
        let allowed = machine && component_clear && product_code(id) && !settings_only(&name, &publisher)
            && key.get_value::<u32,_>("WindowsInstaller").ok() == Some(1)
            && match key.get_value::<u32,_>("NoRemove") {
                Ok(n) => n == 0,
                Err(e) => e.kind() == ErrorKind::NotFound,
            }
            && text(key, "ParentKeyName").is_empty()
            && text(key, "ReleaseType").is_empty();
        Some(Program {
            name, publisher, version: text(key,"DisplayVersion"),
            scope: if machine { "All users" } else { "Current user" },
            bytes: key.get_value::<u32,_>("EstimatedSize").ok().map(|kb| u64::from(kb)*1024),
            date: text(key, "InstallDate"),
            product: allowed.then(|| id.to_owned()),
        })
    }

    pub(super) fn list() -> Report {
        let mut report = Report::default();
        for (root,path,machine) in [(HKEY_CURRENT_USER,MAIN,false),(HKEY_LOCAL_MACHINE,MAIN,true),(HKEY_LOCAL_MACHINE,WOW,true)] {
            let key = match RegKey::predef(root).open_subkey(path) {
                Ok(key) => key,
                Err(e) => { report.partial |= e.kind() != ErrorKind::NotFound; continue; }
            };
            for (i,entry) in key.enum_keys().take(2049).enumerate() {
                if i == 2048 || report.items.len() >= 2048 { report.partial = true; break; }
                let Ok(id) = entry else { report.partial = true; continue };
                let Ok(sub) = key.open_subkey(&id) else { report.partial = true; continue };
                if let Some(item) = read(&sub,&id,machine) { report.items.push(item); }
            }
        }
        report
    }

    fn lookup(id: &str, name: &str) -> AppResult<Program> {
        let invalid = || AppError::Invalid("Entry unavailable or changed. Refresh and use Windows Installed Apps.");
        if !product_code(id) { return Err(invalid()); }
        let mut found = None;
        for base in [MAIN, WOW] {
            let key = match RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(format!("{base}\\{id}")) {
                Ok(key) => key,
                Err(e) if e.kind() == ErrorKind::NotFound => continue,
                Err(_) => return Err(invalid()),
            };
            let item = read(&key,id,true).ok_or_else(invalid)?;
            if item.product.is_none() || item.name != name || found.is_some() { return Err(invalid()); }
            found = Some(item);
        }
        found.ok_or_else(invalid)
    }

    pub(super) fn uninstall(app: tauri::AppHandle, id: String, name: String) -> AppResult<String> {
        let _guard = crate::error::maintenance("Finish the current scan or maintenance before uninstalling.")?;
        let item = lookup(&id,&name)?;
        let prompt = format!("Uninstall {} for all users?\n\nPublisher: {}\nVersion: {}\nProduct: {}\n\nSave your work first. Windows Installer may request administrator approval.", item.name,item.publisher,item.version,id);
        if !app.dialog().message(prompt).title("Soap · Confirm removal")
            .buttons(MessageDialogButtons::OkCancel).blocking_show() {
            return Ok("Uninstall cancelled.".into());
        }
        if lookup(&id,&name)? != item { return Err(AppError::Invalid("Entry changed. Refresh before retrying.")); }
        let mut path = [0u16; 512];
        // Windows writes at most the supplied buffer length. Reject truncated results.
        let len = unsafe { GetSystemDirectoryW(path.as_mut_ptr(), path.len() as u32) } as usize;
        if len == 0 || len >= path.len() { return Err(AppError::Invalid("Windows system directory unavailable.")); }
        let exe = PathBuf::from(std::ffi::OsString::from_wide(&path[..len])).join("msiexec.exe");
        if !exe.is_absolute() { return Err(AppError::Invalid("Invalid Windows system directory.")); }
        let status = Command::new(exe).arg("/x").arg(&id).arg("/norestart").status()?;
        Ok(match status.code() {
            Some(0) => "Windows Installer reported success.".into(),
            Some(1602) => "Uninstall cancelled.".into(),
            Some(3010) => "Uninstalled. Restart Windows to finish.".into(),
            Some(code) => format!("Windows Installer returned code {code}. Removal is unconfirmed."),
            None => "Windows Installer stopped. Check Installed Apps.".into(),
        })
    }
}

#[tauri::command]
pub async fn installed_apps() -> AppResult<Report> {
    #[cfg(windows)]
    { super::blocking(|| Ok(native::list())).await }
    #[cfg(not(windows))]
    Err(AppError::Invalid("Installed apps require Windows."))
}

#[tauri::command]
pub async fn installed_settings() -> AppResult<()> {
    super::startup::open_settings("ms-settings:appsfeatures")
}

#[tauri::command]
pub async fn uninstall_msi(app: tauri::AppHandle, product: String, name: String) -> AppResult<String> {
    #[cfg(windows)]
    { super::blocking(move || native::uninstall(app,product,name)).await }
    #[cfg(not(windows))]
    {
        let _ = (app,product,name);
        Err(AppError::Invalid("Uninstall requires Windows."))
    }
}

#[cfg(test)]
#[path = "../../tests/suite/installed.rs"]
mod tests;

pub(super) fn registered_names() -> (Vec<String>, bool) {
    #[cfg(windows)]
    {
        let report = native::list();
        let incomplete = report.partial || report.items.is_empty();
        (report.items.into_iter().map(|item| item.name.to_ascii_lowercase()).collect(), incomplete)
    }
    #[cfg(not(windows))]
    { (Vec::new(), true) }
}
