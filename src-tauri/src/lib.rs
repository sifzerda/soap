// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
mod scanner;

use scanner::{
    ScannerState,
    start_scan,
    pause_scan,
    resume_scan,
    cancel_scan,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(ScannerState::default())
        .invoke_handler(tauri::generate_handler![
            start_scan,
            pause_scan,
            resume_scan,
            cancel_scan,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running Soap");
}