mod clamav;
mod database;
mod detection;
mod scanner;

use scanner::{
    ScannerState,
    start_scan,
    pause_scan,
    resume_scan,
    cancel_scan,
};

use database::history::{
    get_scan_history,
    get_scan_report,
};

use clamav::{get_clamav_status, definition_status, update_definitions};

static MAINTENANCE: std::sync::Mutex<()> = std::sync::Mutex::new(());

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
            get_scan_history,
            get_scan_report,
            get_clamav_status,
            definition_status,
            update_definitions,
        ])
        .run(tauri::generate_context!())
        .expect("Error while running Soap");
}