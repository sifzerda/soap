fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&[
        "background_settings",
        "cancel_scan",
        "control_engine",
        "definition_status",
        "explorer_menu",
        "get_clamav_status",
        "get_scan_history",
        "get_scan_report",
        "inspect_clamav_setup",
        "list_quarantine",
        "pause_scan",
        "prepare_clamav",
        "quarantine_file",
        "removal_history",
        "remove_quarantined",
        "restore_file",
        "resume_scan",
        "reveal_finding",
        "scan_cache",
        "send_notice",
        "soap_update",
        "set_engine_idle",
        "start_scan",
        "take_explorer_request",
        "update_definitions",
        "validate_yara",
        "verify_definitions",
        "verify_quarantined",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("Could not build Soap permissions");
}
