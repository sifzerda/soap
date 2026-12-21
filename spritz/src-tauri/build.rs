fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&["preview_cleanup", "recycle_selected", "bin_summary", "browser_caches", "developer_usage"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("Could not build Spritz permissions");
}
