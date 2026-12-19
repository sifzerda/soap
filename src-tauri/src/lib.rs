mod background;
mod clamav;
mod database;
mod detection;
mod explorer;
mod quarantine;
mod scanner;

use scanner::{ScannerState, cancel_scan, pause_scan, resume_scan, start_scan};

use database::history::{get_scan_history, get_scan_report};

use clamav::{
    control_engine, definition_status, get_clamav_status, set_engine_idle, update_definitions,
};

static MAINTENANCE: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[tauri::command]
async fn validate_yara(source: String) -> Result<detection::yara::Stats, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = MAINTENANCE
            .try_lock()
            .map_err(|_| "Finish the scan or update before validating rules.".to_string())?;
        detection::yara::compile(&source).map(|(_, stats)| stats)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = {
        use tauri::{Emitter, Manager};
        explorer::accept(
            &std::env::args_os()
                .map(|v| v.to_string_lossy().into_owned())
                .collect::<Vec<_>>(),
        );
        builder.plugin(tauri_plugin_single_instance::init(|app, args, _| {
            explorer::accept(&args);
            let _ = app.emit("soap-explorer", ());
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
    };
    #[cfg(windows)]
    let builder = builder.on_window_event(background::window_event);
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(ScannerState::default())
        .invoke_handler(tauri::generate_handler![
            validate_yara,
            background::background_settings,
            explorer::explorer_menu,
            explorer::take_explorer_request,
            quarantine::quarantine_file,
            quarantine::list_quarantine,
            quarantine::restore_file,
            quarantine::remove_quarantined,
            quarantine::removal_history,
            start_scan,
            pause_scan,
            resume_scan,
            cancel_scan,
            get_scan_history,
            get_scan_report,
            get_clamav_status,
            control_engine,
            set_engine_idle,
            definition_status,
            clamav::verify_definitions,
            update_definitions,
        ])
        .setup(|_app| {
            #[cfg(windows)]
            if let Err(e) = background::setup(_app.handle()) {
                eprintln!("Tray setup failed: {e}");
            }
            clamav::lifecycle::monitor();
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Error while building Soap")
        .run(|_, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                clamav::lifecycle::exit();
            }
        });
}

#[cfg(test)]
#[path = "../tests/suite/mod.rs"]
mod regression_tests;
