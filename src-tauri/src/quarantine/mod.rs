use crate::error::{AppError, AppResult, blocking, maintenance};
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
) -> AppResult<T> {
    blocking(move || {
        let _guard = maintenance("Wait for the current scan or maintenance task to finish.")?;
        let root = database_path(&app)?.with_file_name("quarantine");
        std::fs::create_dir_all(&root)?;
        let home = dirs::home_dir().ok_or(AppError::NoProfile)?;
        op(Vault { home, root }).map_err(AppError::from)
    })
    .await
}

#[tauri::command]
pub async fn quarantine_file(app: AppHandle, id: i64, index: usize) -> AppResult<()> {
    let report = get_scan_report(app.clone(), id).await?;
    let mut json: serde_json::Value = serde_json::from_str(&report)?;
    let row = json
        .pointer_mut(&format!("/detection/detections/{index}"))
        .ok_or(AppError::Invalid("Finding missing from saved scan."))?;
    let finding: Finding = serde_json::from_value(row.take())?;
    run(app, move |v| v.isolate(finding, timestamp())).await
}
#[tauri::command]
pub async fn list_quarantine(app: AppHandle) -> AppResult<Vec<Item>> {
    run(app, |v| v.list()).await
}
#[tauri::command]
pub async fn restore_file(app: AppHandle, id: uuid::Uuid) -> AppResult<()> {
    run(app, move |v| v.restore(id)).await
}

#[tauri::command]
pub async fn remove_quarantined(
    app: AppHandle,
    id: uuid::Uuid,
    hash: String,
    confirmation: String,
) -> AppResult<()> {
    run(app, move |v| {
        v.remove(id, &hash, &confirmation, timestamp())
    })
    .await
}

#[tauri::command]
pub async fn removal_history(app: AppHandle) -> AppResult<Vec<vault::Removal>> {
    run(app, |v| v.removals()).await
}
