use crate::error::AppResult;
pub mod history;
pub mod recovery;
pub mod models;

mod store;
use rusqlite::Connection;
pub(crate) use store::Database;

use std::{fs, path::PathBuf};

use tauri::{AppHandle, Manager};

/* -------------------- DATABASE LOCATION -------------------- */

pub fn database_path(app: &AppHandle) -> AppResult<PathBuf> {
    let directory = app.path().app_local_data_dir()?;

    fs::create_dir_all(&directory)?;

    Ok(directory.join("soap.db"))
}

fn with_db<T>(app: &AppHandle, op: impl FnOnce(&mut Connection) -> AppResult<T>) -> AppResult<T> {
    app.state::<Database>().with(|| database_path(app), op)
}
