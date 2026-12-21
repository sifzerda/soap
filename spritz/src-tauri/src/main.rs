#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../../../src-tauri/src/scanner/exclusions.rs"]
mod exclusions;
#[path = "../../../src-tauri/src/scanner/cleanup.rs"]
mod cleanup;
mod error;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![cleanup::preview_cleanup, cleanup::recycle_selected, cleanup::bin_summary, cleanup::browsers::browser_caches, cleanup::developer::developer_usage])
        .run(tauri::generate_context!())
        .expect("Could not launch Spritz");
}
