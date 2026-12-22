#[cfg(any(windows, test))]
mod policy;
#[cfg(windows)]
mod windows;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    executable: Option<String>,
    available: bool,
    minimise: bool,
    close: bool,
    startup: Option<bool>,
    warning: Option<String>,
}

#[tauri::command]
pub fn background_settings(
    app: tauri::AppHandle,
    setting: Option<String>,
    enabled: Option<bool>,
) -> Result<Preferences, String> {
    #[cfg(windows)]
    return windows::settings(&app, setting.as_deref(), enabled);
    #[cfg(not(windows))]
    {
        let _ = (app, setting, enabled);
        Err("Tray settings require Windows.".into())
    }
}

#[cfg(windows)]
pub use windows::{setup, window_event};
