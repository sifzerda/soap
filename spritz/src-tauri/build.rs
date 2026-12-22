fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&["preview_cleanup", "recycle_selected", "bin_summary", "browser_caches", "developer_usage", "disk_usage", "find_duplicates", "startup_inventory", "startup_settings", "installed_apps", "installed_settings", "uninstall_msi", "review_leftovers"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("Could not build Spritz permissions");
}
