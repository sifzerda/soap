use super::models::{HistoryEntry, HistoryPage};
use crate::error::{AppError, AppResult};
use rusqlite::{Connection, params};
use std::{path::PathBuf, sync::{LazyLock, Mutex}, time::Duration};

#[derive(Default)]
pub(crate) struct Database(Mutex<Option<Connection>>);

impl Database {
    // Only blocking tasks enter here. Keep the guard private and never hold it across await.
    pub(super) fn with<T>(
        &self,
        path: impl FnOnce() -> AppResult<PathBuf>,
        operation: impl FnOnce(&mut Connection) -> AppResult<T>,
    ) -> AppResult<T> {
        let mut slot = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let connection = match slot.as_mut() {
            Some(db) => db,
            None => slot.insert(open(path()?)?),
        };
        operation(connection)
    }
}

fn open(path: PathBuf) -> AppResult<Connection> {
    let connection = Connection::open(path)?;
    connection.busy_timeout(Duration::from_secs(5))?;

    connection.execute_batch(
        "
        PRAGMA foreign_keys = ON;
        PRAGMA trusted_schema = OFF;
        PRAGMA secure_delete = ON;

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

pub(super) fn insert(
    db: &mut Connection,
    kind: &str,
    started: i64,
    finished: i64,
    roots: &str,
    report: &str,
) -> AppResult<()> {
    db.prepare_cached(
        "INSERT INTO scans (kind, started, finished, roots, report) VALUES (?1, ?2, ?3, ?4, ?5)",
    )?
    .execute(params![kind, started, finished, roots, report])?;
    Ok(())
}

pub(super) fn report(db: &mut Connection, id: i64) -> AppResult<String> {
    Ok(db
        .prepare_cached("SELECT report FROM scans WHERE id = ?1")?
        .query_row([id], |r| r.get(0))?)
}

pub(super) fn finding(db: &mut Connection, id: i64, index: usize) -> AppResult<String> {
    const MISSING: AppError = AppError::Invalid("Finding missing from saved scan.");
    // Keep JSON array indices within SQLite's signed integer range.
    let index = i32::try_from(index).map_err(|_| MISSING)?;
    let path = format!("$.detection.detections[{index}]");
    let row: Option<String> = db
        .prepare_cached("SELECT report -> ?2 FROM scans WHERE id = ?1")?
        .query_row(params![id, path], |r| r.get(0))?;
    row.filter(|value| value.starts_with('{')).ok_or(MISSING)
}

const PAGE_SIZE: i64 = 25;
const COLUMNS: &str = "SELECT id,kind,started,finished,roots,
    json_extract(report,'$.cancelled'), json_extract(report,'$.files'),
    json_extract(report,'$.detection.malwareCount'), json_extract(report,'$.detection.testCount')
    FROM scans";
const FILTER: &str = " WHERE instr(lower(kind || ' ' || roots), lower(?1)) > 0";

// Construct each query once per process. Keep the unfiltered path free of
// string concatenation and case conversion inside SQLite.
static ALL: LazyLock<String> = LazyLock::new(|| page_sql(""));
static MATCHING: LazyLock<String> = LazyLock::new(|| page_sql(FILTER));
static COUNT_MATCHING: LazyLock<String> =
    LazyLock::new(|| format!("SELECT COUNT(*) FROM scans{FILTER}"));

fn page_sql(predicate: &str) -> String {
    format!("{COLUMNS}{predicate} ORDER BY id DESC LIMIT {PAGE_SIZE} OFFSET ?2")
}

pub(super) fn page(db: &mut Connection, search: &str, page: u32) -> AppResult<HistoryPage> {
    let tx = db.transaction()?;
    let search = search.trim();
    let offset = i64::from(page) * PAGE_SIZE;
    let entries = {
        let sql = if search.is_empty() { &ALL } else { &MATCHING };
        let mut statement = tx.prepare_cached(sql.as_str())?;
        let rows = statement.query_map(params![search, offset], |row| {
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
        })?;
        rows.collect::<Result<Vec<_>, _>>()?
    };
    // A short page proves the total unless the user paged beyond the end.
    // Keep fallback counts in the same read snapshot as the entries.
    let count = entries.len() as i64;
    let total = if count < PAGE_SIZE && (count != 0 || offset == 0) {
        offset + count
    } else if search.is_empty() {
        tx.prepare_cached("SELECT COUNT(*) FROM scans")?
            .query_row([], |row| row.get::<_, i64>(0))?
    } else {
        tx.prepare_cached(COUNT_MATCHING.as_str())?
            .query_row([search], |row| row.get::<_, i64>(0))?
    };
    tx.commit()?;
    Ok(HistoryPage { entries, total })
}

#[cfg(test)]
#[path = "../../tests/suite/database.rs"]
mod tests;
