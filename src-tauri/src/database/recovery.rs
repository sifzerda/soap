use crate::error::{AppError, AppResult, blocking, maintenance};
use rusqlite::{Connection, OpenFlags};
use std::path::Path;
use tauri::AppHandle;

fn checked(path: &Path) -> AppResult<Connection> {
    if !path.symlink_metadata()?.is_file() {
        return Err(AppError::Invalid("Expected a regular database file."));
    }
    let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    db.pragma_update(None, "trusted_schema", false)?;
    let result: String = db.query_row("PRAGMA integrity_check(1)", [], |row| row.get(0))?;
    if result != "ok" || db.prepare("PRAGMA foreign_key_check")?.exists([])? {
        return Err(AppError::Invalid("Database check failed. Preserve the original files."));
    }
    Ok(db)
}

fn inspect(path: &Path, backup: bool) -> AppResult<String> {
    let db = checked(path)?;
    if !backup {
        return Ok("Database integrity and foreign key checks passed.".into());
    }
    let id = uuid::Uuid::new_v4();
    let temp = path.with_file_name(format!("soap-{id}.partial"));
    let dest = path.with_file_name(format!("soap-{id}.db"));
    let name = temp.to_str().ok_or(AppError::Invalid("Invalid backup path."))?;
    std::fs::File::create_new(&temp)?;
    let result = (|| -> AppResult<()> {
        db.execute("VACUUM INTO ?1", [name])?;
        drop(checked(&temp)?);
        std::fs::hard_link(&temp, &dest)?;
        Ok(())
    })();
    let removed = std::fs::remove_file(&temp);
    result?;
    removed?;
    Ok(format!("Verified backup saved to {}", dest.display()))
}

#[tauri::command]
pub async fn history_maintenance(app: AppHandle, backup: bool) -> AppResult<String> {
    blocking(move || {
        let _guard = maintenance("Another operation is in progress.")?;
        inspect(&super::database_path(&app)?, backup)
    }).await
}

#[cfg(test)]
#[path = "../../tests/suite/resilience.rs"]
mod tests;
