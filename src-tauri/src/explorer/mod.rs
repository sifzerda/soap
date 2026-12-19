#[cfg(windows)]
mod registry;
pub mod request;
use std::{collections::VecDeque, sync::Mutex};
static PENDING: Mutex<VecDeque<Result<String, String>>> = Mutex::new(VecDeque::new());

pub fn accept(args: &[String]) {
    if let Some(result) = request::parse(args).transpose() {
        let mut queue = PENDING.lock().unwrap_or_else(|e| e.into_inner());
        if queue.len() < 32 {
            queue.push_back(result)
        }
    }
}

#[tauri::command]
pub fn take_explorer_request() -> Result<Option<String>, String> {
    PENDING
        .lock()
        .map_err(|_| "Explorer queue unavailable.")?
        .pop_front()
        .transpose()
}

#[tauri::command]
pub fn explorer_menu(enable: Option<bool>) -> Result<String, String> {
    #[cfg(windows)]
    {
        if cfg!(debug_assertions) {
            return Ok("development".into());
        }
        registry::configure(enable).map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Ok("unsupported".into())
    }
}
