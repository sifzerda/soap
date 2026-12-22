use crate::error::{AppError, AppResult, blocking, maintenance};
mod background;
mod scheduler;
mod clamav;
mod database;
mod detection;
mod diagnostics;
mod error;
mod explorer;
mod notifications;
mod quarantine;
mod scanner;
mod updates;

use scanner::{ScannerState, cancel_scan, pause_scan, resume_scan, start_scan};

use database::history::{get_scan_history, get_scan_report};

use clamav::{
    control_engine, definition_status, get_clamav_status, set_engine_idle, update_definitions,
};

static MAINTENANCE: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[tauri::command]
async fn validate_yara(source: String) -> AppResult<detection::yara::Stats> {
    blocking(move || {
        let _guard = maintenance("Finish the scan or update before validating rules.")?;
        detection::yara::compile(&source)
            .map(|(_, stats)| stats)
            .map_err(AppError::Rules)
    })
    .await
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
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    let builder = builder
        .plugin(tauri_plugin_dialog::init())
        .manage(ScannerState::default())
        .manage(database::Database::default());
    #[cfg(not(feature = "combined"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
            validate_yara,
            scanner::adware::review_adware,
            scanner::launches::review_launches,
            scanner::network::review_network,
            background::background_settings,
            scheduler::schedule_task,
            explorer::explorer_menu,
            explorer::take_explorer_request,
            explorer::reveal_finding,
            quarantine::quarantine_file,
            quarantine::list_quarantine,
            quarantine::verify_quarantined,
            quarantine::restore_file,
            quarantine::remove_quarantined,
            quarantine::removal_history,
            detection::cache::scan_cache,
            notifications::send_notice,
            updates::soap_update,
            start_scan,
            pause_scan,
            resume_scan,
            cancel_scan,
            database::recovery::history_maintenance,
            get_scan_history,
            get_scan_report,
            get_clamav_status,
            clamav::inspect_clamav_setup,
            clamav::prepare_clamav,
            control_engine,
            set_engine_idle,
            definition_status,
            clamav::verify_definitions,
            update_definitions,
        ]);
    #[cfg(feature = "combined")]
    let builder = builder.invoke_handler(tauri::generate_handler![
            validate_yara,
            scanner::adware::review_adware,
            scanner::launches::review_launches,
            scanner::network::review_network,
            background::background_settings,
            scheduler::schedule_task,
            explorer::explorer_menu,
            explorer::take_explorer_request,
            explorer::reveal_finding,
            quarantine::quarantine_file,
            quarantine::list_quarantine,
            quarantine::verify_quarantined,
            quarantine::restore_file,
            quarantine::remove_quarantined,
            quarantine::removal_history,
            detection::cache::scan_cache,
            notifications::send_notice,
            updates::soap_update,
            scanner::cleanup::preview_cleanup,
            scanner::cleanup::recycle_selected,
            scanner::cleanup::bin_summary,
            scanner::cleanup::browsers::browser_caches,
            scanner::cleanup::developer::developer_usage, scanner::cleanup::developer::disk_usage, scanner::cleanup::developer::duplicates::find_duplicates, scanner::cleanup::startup::startup_inventory, scanner::cleanup::startup::startup_settings, scanner::cleanup::installed::installed_apps, scanner::cleanup::installed::installed_settings, scanner::cleanup::installed::uninstall_msi, scanner::cleanup::browsers::leftovers::review_leftovers,
            start_scan,
            pause_scan,
            resume_scan,
            cancel_scan,
            database::recovery::history_maintenance,
            get_scan_history,
            get_scan_report,
            get_clamav_status,
            clamav::inspect_clamav_setup,
            clamav::prepare_clamav,
            control_engine,
            set_engine_idle,
            definition_status,
            clamav::verify_definitions,
            update_definitions,
        ]);
    builder
        .setup(|_app| {
            use tauri::Manager;
            if let Some(window) = _app.get_webview_window("main") {
                window.set_title(if cfg!(feature = "combined") { "Soap" } else { "Soap Shield" })?;
            }
            if let Ok(dir) = _app.path().app_log_dir() {
                diagnostics::init(dir);
            }
            #[cfg(windows)]
            if background::setup(_app.handle()).is_err() {
                tracing::warn!(name: "tray_setup_failed", target: "soap", "");
            }
            clamav::lifecycle::start_idle_timer();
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
