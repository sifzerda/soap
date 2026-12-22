// Reuse only a previous complete no-match after reading the current file again.
use crate::{
    clamav::{client, lifecycle, updates},
    database::{database_path, history::timestamp},
    error::{AppResult, blocking, maintenance},
};
use rusqlite::{Connection, params};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap, fs, path::{Path, PathBuf}, sync::Mutex, time::UNIX_EPOCH,
};

type Key = [u8; 32];
const CAP: usize = 100_000;
const DAY: i64 = 86_400_000;

#[derive(Clone, Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub hits: u64,
    pub bytes: u64,
    pub stored: usize,
    pub status: String,
}

pub struct Cache {
    db: PathBuf,
    scope: Key,
    previous: HashMap<Key, (Key, i64)>,
    pending: Mutex<HashMap<Key, Key>>,
    pub clamav: bool,
    pub yara: bool,

}

fn location(app: &tauri::AppHandle) -> AppResult<PathBuf> {
    Ok(database_path(app)?.with_file_name("scan-cache.sqlite"))
}

fn connect(path: &Path) -> rusqlite::Result<Connection> {
    let db = Connection::open(path)?;
    db.busy_timeout(std::time::Duration::from_millis(500))?;
    db.execute_batch(
        "PRAGMA trusted_schema=OFF;
         PRAGMA secure_delete=ON;
         CREATE TABLE IF NOT EXISTS clean_v1(
            identity BLOB PRIMARY KEY, digest BLOB NOT NULL, scope BLOB NOT NULL,
            checked INTEGER NOT NULL
         ) WITHOUT ROWID;
         CREATE INDEX IF NOT EXISTS by_age ON clean_v1(checked);"
    )?;
    Ok(db)
}

fn policy(av: bool, source: Option<&str>, limit: u64) -> Result<Key, &'static str> {
    let mut h = Sha256::new();
    h.update(b"soap-clean-v1");
    h.update(env!("CARGO_PKG_VERSION"));
    h.update(include_bytes!("signatures.rs"));
    h.update(include_bytes!("yara.rs"));
    h.update(include_bytes!("hasher.rs"));
    h.update(include_bytes!("archives.rs"));
    h.update(include_bytes!("mod.rs"));
    h.update([av as u8, source.is_some() as u8]);
    h.update(limit.to_le_bytes());
    if let Some(text) = source {
        h.update(Sha256::digest(text.as_bytes()));
    }
    if av {
        let reason = "Fresh checks · managed engine or definition identity unavailable";
        let (Some(_), false) = lifecycle::snapshot() else { return Err(reason) };
        let version = client::version().map_err(|_| reason)?;
        let root = updates::root().map_err(|_| reason)?;
        let defs = updates::inspect(&root).map_err(|_| reason)?;
        let daily = defs.daily.ok_or(reason)?;
        if version.split('/').nth(1).and_then(|s| s.parse::<u64>().ok()) != Some(daily)
            || !defs.missing.is_empty() || !defs.invalid.is_empty()
        {
            return Err(reason);
        }
        // Untracked local signatures or another configured database require fresh checks.
        let setup = crate::clamav::setup::inspect(&root);
        if !setup.issues.is_empty() || !setup.missing.is_empty() { return Err(reason); }
        for entry in fs::read_dir(root.join("database")).map_err(|_| reason)? {
            let entry = entry.map_err(|_| reason)?;
            let name = entry.file_name();
            let name = name.to_str().ok_or(reason)?;
            if name != "freshclam.dat" && !defs.databases.iter().any(|db| db.file == name) {
                return Err(reason);
            }
        }
        h.update(Sha256::digest(version.as_bytes()));
        h.update(Sha256::digest(fs::read(root.join("clamd.conf")).map_err(|_| reason)?));
        h.update(updates::fingerprint(&root).map_err(|_| reason)?);
    }
    Ok(h.finalize().into())
}

impl Cache {
    pub fn open(app: &tauri::AppHandle, av: bool, source: Option<&str>, limit: u64) -> Result<Self, &'static str> {
        if !av && source.is_none() { return Err("Fresh checks · no reusable engine enabled"); }
        let scope = policy(av, source, limit)?;
        let error = "Fresh checks · scan cache unavailable";
        Self::load(location(app).map_err(|_| error)?, scope, av, source.is_some(), timestamp())
            .map_err(|_| error)
    }

    fn load(db: PathBuf, scope: Key, clamav: bool, yara: bool, now: i64) -> rusqlite::Result<Self> {
        let conn = connect(&db)?;
        conn.execute("DELETE FROM clean_v1 WHERE scope != ?1 OR checked <= ?2 OR checked > ?3",
            params![&scope[..], now - DAY, now])?;
        let mut stmt = conn.prepare("SELECT identity, digest, checked FROM clean_v1 WHERE scope=?1 ORDER BY checked DESC LIMIT ?2")?;
        let mut rows = stmt.query(params![&scope[..], CAP as i64])?;
        let mut previous = HashMap::new();

        while let Some(row) = rows.next()? {
            use rusqlite::types::ValueRef::Blob;
            // Borrow the SQLite row until the fixed-size keys have been copied.
            let (Blob(id), Blob(digest)) = (row.get_ref(0)?, row.get_ref(1)?) else {
                continue;
            };
            if let (Ok(id), Ok(digest)) = (Key::try_from(id), Key::try_from(digest)) {
                previous.insert(id, (digest, row.get::<_, i64>(2)? + DAY));
            }
        }
        Ok(Self { db, scope, previous, pending: Mutex::default(), clamav, yara })
    }

    pub fn identity(&self, path: &Path, meta: &fs::Metadata) -> Option<Key> {
        if meta.len() > super::yara::LIMIT as u64 || super::archives::named(path).is_some() {
            return None;
        }
        let mut h = Sha256::new();
        h.update(meta.len().to_le_bytes());
        h.update(meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_nanos().to_le_bytes());
        h.update(path.as_os_str().as_encoded_bytes());
        Some(h.finalize().into())
    }

    pub fn candidate(&self, id: &Key) -> Option<&Key> {
        self.previous.get(id).and_then(|(digest, expires)| {
            let now = timestamp();
            (now >= *expires - DAY && now < *expires).then_some(digest)
        })
    }

    pub fn remember(&self, id: Key, digest: Key) {
        if let Ok(mut entries) = self.pending.lock() && entries.len() < CAP {
            entries.insert(id, digest);
        }
    }

    pub fn save(&self) -> rusqlite::Result<usize> {
        let entries = self.pending.lock().unwrap_or_else(|e| e.into_inner());
        if entries.is_empty() { return Ok(0); }
        let mut conn = connect(&self.db)?;
        let tx = conn.transaction()?;
        let now = timestamp();
        {
            let mut insert = tx.prepare("INSERT OR REPLACE INTO clean_v1 VALUES (?1,?2,?3,?4)")?;
            for (id, digest) in entries.iter() {
                insert.execute(params![&id[..], &digest[..], &self.scope[..], now])?;
            }
        }
        trim_cache(&tx, CAP as i64)?;
        tx.commit()?;
        Ok(entries.len())
    }
}

// Walk the age index from the oldest end for only the excess entries.
// The caller holds the write transaction across the count and removal.
fn trim_cache(db: &Connection, cap: i64) -> rusqlite::Result<()> {
    let excess = entry_count(db)? - cap;
    if excess > 0 {
        db.execute("DELETE FROM clean_v1 WHERE identity IN
            (SELECT identity FROM clean_v1 ORDER BY checked, identity LIMIT ?1)", [excess])?;
    }
    Ok(())
}

fn entry_count(db: &Connection) -> rusqlite::Result<i64> {
    db.query_row("SELECT COUNT(*) FROM clean_v1", [], |row| row.get::<_, i64>(0))
}

#[tauri::command]
pub async fn scan_cache(app: tauri::AppHandle, clear: bool) -> AppResult<i64> {
    blocking(move || {
        let _lock = maintenance("Wait for the scan or maintenance task to finish.")?;
        let path = location(&app)?;
        if !path.try_exists()? { return Ok(0); }
        let db = connect(&path)?;
        if clear { db.execute("DELETE FROM clean_v1", [])?; }
        Ok(entry_count(&db)?)
    }).await
}

#[cfg(test)]
#[path = "../../tests/suite/scan_cache.rs"]
mod tests;
