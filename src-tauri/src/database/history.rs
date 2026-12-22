use std::{
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};

use tauri::AppHandle;

use super::{models::HistoryPage, store, with_db};
use crate::error::{AppResult, blocking};
use crate::scanner::models::ScanProgress;

/* -------------------- TIMESTAMP -------------------- */

pub fn timestamp() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

/* -------------------- SAVE SCAN -------------------- */

pub(crate) fn scan_roots(targets: &[PathBuf]) -> String {
    let mut roots = String::new();
    for (index, path) in targets.iter().enumerate() {
        if index != 0 {
            roots.push('\n');
        }
        roots.push_str(&path.to_string_lossy());
    }
    roots
}

pub fn save_scan(
    app: &AppHandle,
    kind: &str,
    started: i64,
    finished: i64,
    roots: &str,
    progress: &ScanProgress,
) -> AppResult<()> {
    let report = serde_json::to_string(progress)?;

    with_db(app, |db| {
        store::insert(db, kind, started, finished, roots, &report)
    })
}

#[tauri::command]
pub async fn get_scan_history(app: AppHandle, search: String, page: u32) -> AppResult<HistoryPage> {
    blocking(move || with_db(&app, |db| store::page(db, &search, page))).await
}

#[tauri::command]
pub async fn get_scan_report(app: AppHandle, id: i64) -> AppResult<String> {
    blocking(move || with_db(&app, |db| store::report(db, id))).await
}

pub(crate) async fn get_finding(app: AppHandle, id: i64, index: usize) -> AppResult<String> {
    blocking(move || with_db(&app, |db| store::finding(db, id, index))).await
}
