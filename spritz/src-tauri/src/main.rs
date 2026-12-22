#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[path = "../../../src-tauri/src/scanner/exclusions.rs"]
mod exclusions;
#[path = "../../../src-tauri/src/scanner/startup_sources.rs"]
mod startup_sources;
#[path = "../../../src-tauri/src/scanner/cleanup.rs"]
mod cleanup;
mod error;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![cleanup::preview_cleanup, cleanup::recycle_selected, cleanup::bin_summary, cleanup::browsers::browser_caches, cleanup::developer::developer_usage, cleanup::developer::disk_usage, cleanup::developer::duplicates::find_duplicates, cleanup::startup::startup_inventory, cleanup::startup::startup_settings, cleanup::installed::installed_apps, cleanup::installed::installed_settings, cleanup::installed::uninstall_msi, cleanup::browsers::leftovers::review_leftovers])
        .run(tauri::generate_context!())
        .expect("Could not launch Spritz");
}
