use rusqlite::params;

use std::{
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};

use tauri::AppHandle;

use super::{
    connect,
    models::{HistoryEntry, HistoryPage},
};

use crate::scanner::models::ScanProgress;

/* -------------------- TIMESTAMP -------------------- */

pub fn timestamp() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

/* -------------------- SAVE SCAN -------------------- */

pub fn save_scan(
    app: &AppHandle,
    kind: &str,
    started: i64,
    finished: i64,
    targets: &[PathBuf],
    progress: &ScanProgress,
) -> Result<(), String> {
    let connection = connect(app)?;

    let roots = targets.iter()
        .map(|path| path.to_string_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("\n");

    let report = serde_json::to_string(progress)
        .map_err(|error| error.to_string())?;

    connection.execute(
        "
        INSERT INTO scans (
            kind,
            started,
            finished,
            roots,
            report
        )
        VALUES (?1, ?2, ?3, ?4, ?5)
        ",
        params![kind, started, finished, roots, report],
    ).map_err(|error| error.to_string())?;

    Ok(())
}

/* -------------------- LOAD HISTORY -------------------- */

#[tauri::command]
pub async fn get_scan_history(
    app: AppHandle,
    search: String,
    page: u32,
) -> Result<HistoryPage, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut connection = connect(&app)?;

        let transaction = connection.transaction()
            .map_err(|error| error.to_string())?;

        let search = search.trim();
        let offset = i64::from(page) * 25;

        // An unfiltered count lets SQLite use its fast count operation.
        let total: i64 = if search.is_empty() {
            transaction.query_row("SELECT COUNT(*) FROM scans", [], |row| row.get(0))
        } else {
            transaction.query_row(
                "SELECT COUNT(*) FROM scans WHERE instr(lower(kind || ' ' || roots), lower(?1)) > 0",
                [search],
                |row| row.get(0),
            )
        }.map_err(|error| error.to_string())?;

        let entries = {
            let mut statement = transaction.prepare(
                "
                SELECT
                    id,
                    kind,
                    started,
                    finished,
                    roots,
                    json_extract(report, '$.cancelled'),
                    json_extract(report, '$.files'),
                    json_extract(report, '$.detection.malwareCount'),
                    json_extract(report, '$.detection.testCount')
                FROM scans
                WHERE ?1 = '' OR instr(lower(kind || ' ' || roots), lower(?1)) > 0
                ORDER BY id DESC
                LIMIT 25 OFFSET ?2
                "
            ).map_err(|error| error.to_string())?;

            let rows = statement.query_map(
                params![search, offset],
                |row| {
                    Ok(HistoryEntry {
                        id: row.get(0)?,
                        kind: row.get(1)?,
                        started: row.get(2)?,
                        finished: row.get(3)?,
                        roots: row.get(4)?,
                        cancelled: row.get(5)?,
                        files: row.get(6)?,
                        malware_count: row.get(7)?,
                        test_count: row.get(8)?,
                    })
                },
            ).map_err(|error| error.to_string())?;

            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|error| error.to_string())?
        };

        transaction.commit()
            .map_err(|error| error.to_string())?;

        Ok(HistoryPage { entries, total })
    })
    .await
    .map_err(|error| error.to_string())?
}

/* -------------------- LOAD INDIVIDUAL REPORT -------------------- */

#[tauri::command]
pub async fn get_scan_report(
    app: AppHandle,
    id: i64,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let connection = connect(&app)?;

        connection.query_row(
            "SELECT report FROM scans WHERE id = ?1",
            params![id],
            |row| row.get::<_, String>(0),
        ).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}