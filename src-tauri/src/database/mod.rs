use crate::error::AppResult;
pub mod history;
pub mod models;

use rusqlite::Connection;

use std::{fs, path::PathBuf, time::Duration};

use tauri::{AppHandle, Manager};

/* -------------------- DATABASE LOCATION -------------------- */

pub fn database_path(app: &AppHandle) -> AppResult<PathBuf> {
    let directory = app.path().app_local_data_dir()?;

    fs::create_dir_all(&directory)?;

    Ok(directory.join("soap.db"))
}

/* -------------------- DATABASE CONNECTION -------------------- */

pub fn connect(app: &AppHandle) -> AppResult<Connection> {
    let path = database_path(app)?;

    let connection = Connection::open(path)?;

    connection.busy_timeout(Duration::from_secs(5))?;

    connection.execute_batch(
        "
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS scans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            kind TEXT NOT NULL,
            started INTEGER NOT NULL,
            finished INTEGER NOT NULL,
            roots TEXT NOT NULL,
            report TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_scans_started
        ON scans(started DESC);

        CREATE INDEX IF NOT EXISTS idx_scans_kind
        ON scans(kind);
        ",
    )?;

    Ok(connection)
}
