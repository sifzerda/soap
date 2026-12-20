mod vault;
use crate::database::{
    database_path,
    history::{get_scan_report, timestamp},
};
use tauri::AppHandle;
use vault::{Finding, Item, Vault};

async fn run<T: Send + 'static>(
    app: AppHandle,
    op: impl FnOnce(Vault) -> std::io::Result<T> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = crate::MAINTENANCE
            .try_lock()
            .map_err(|_| "Wait for the current scan or maintenance task to finish.".to_string())?;
        let root = database_path(&app)?.with_file_name("quarantine");
        std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
        let home = dirs::home_dir().ok_or_else(|| "User profile unavailable.".to_string())?;
        op(Vault { home, root }).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn quarantine_file(app: AppHandle, id: i64, index: usize) -> Result<(), String> {
    let report = get_scan_report(app.clone(), id).await?;
    let mut json: serde_json::Value = serde_json::from_str(&report).map_err(|e| e.to_string())?;
    let row = json
        .pointer_mut(&format!("/detection/detections/{index}"))
        .ok_or("Finding missing from saved scan.")?;
    let finding: Finding = serde_json::from_value(row.take()).map_err(|e| e.to_string())?;
    run(app, move |v| v.isolate(finding, timestamp())).await
}
#[tauri::command]
pub async fn list_quarantine(app: AppHandle) -> Result<Vec<Item>, String> {
    run(app, |v| v.list()).await
}
#[tauri::command]
pub async fn restore_file(app: AppHandle, id: uuid::Uuid) -> Result<(), String> {
    run(app, move |v| v.restore(id)).await
}

#[tauri::command]
pub async fn remove_quarantined(
    app: AppHandle,
    id: uuid::Uuid,
    hash: String,
    confirmation: String,
) -> Result<(), String> {
    run(app, move |v| {
        v.remove(id, &hash, &confirmation, timestamp())
    })
    .await
}

#[tauri::command]
pub async fn removal_history(app: AppHandle) -> Result<Vec<vault::Removal>, String> {
    run(app, |v| v.removals()).await
}
