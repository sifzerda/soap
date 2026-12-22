use super::{AppError, AppResult};
use super::super::startup_sources::Inventory;
#[cfg(windows)]
use super::super::startup_sources::native;

#[tauri::command]
pub async fn startup_inventory() -> AppResult<Inventory> {
    #[cfg(windows)]
    {
        super::blocking(|| Ok(native::inspect(true))).await
    }
    #[cfg(not(windows))]
    Err(AppError::Invalid("Startup review requires Windows."))
}

#[tauri::command]
pub async fn startup_settings() -> AppResult<()> {
    open_settings("ms-settings:startupapps")
}

pub(super) fn open_settings(_page: &'static str) -> AppResult<()> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use std::ptr::{null, null_mut};
        let uri: Vec<u16> = _page.encode_utf16().chain([0]).collect();
        // Fixed system URI only. No entry name, path or command is executed.
        let result = unsafe { ShellExecuteW(null_mut(), null(), uri.as_ptr(), null(), null(), 1) };
        if result as isize > 32 { return Ok(()); }
    }
    Err(AppError::Invalid("Open Windows Settings > Apps manually."))
}

