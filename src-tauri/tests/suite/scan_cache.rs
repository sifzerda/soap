use super::*;
use crate::detection::{hasher::{hash_file, HashResult}, yara};

struct Temp(PathBuf);
impl Temp {
    fn new() -> Self {
        let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
        fs::create_dir(&path).unwrap();
        Self(path)
    }
    fn cache(&self, scope: Key) -> Cache {
        Cache::load(self.0.join("test.db"), scope, false, true, timestamp()).unwrap()
    }
}
impl Drop for Temp {
    fn drop(&mut self) { let _ = fs::remove_dir_all(&self.0); }
}

#[test]
fn sqlite_honours_policy_expiry_and_reopen() {
    let temp = Temp::new();
    let c = temp.cache([1;32]);
    c.remember([2;32], [3;32]);
    assert_eq!(c.save().unwrap(), 1);
    assert_eq!(temp.cache([1;32]).candidate(&[2;32]), Some(&[3;32]));
    let db = connect(&c.db).unwrap();
    db.execute("UPDATE clean_v1 SET checked=?1", [timestamp() - DAY]).unwrap();
    assert!(temp.cache([1;32]).candidate(&[2;32]).is_none());
    c.save().unwrap();
    assert!(temp.cache([4;32]).candidate(&[2;32]).is_none());
    assert!(temp.cache([1;32]).candidate(&[2;32]).is_none());
}

#[test]
fn source_and_limit_changes_select_a_new_policy() {
    let a = policy(false, Some("rule A"), 100).unwrap();
    assert_ne!(a, policy(false, Some("rule B"), 100).unwrap());
    assert_ne!(a, policy(false, Some("rule A"), 200).unwrap());
    assert_ne!(policy(false, None, 100).unwrap(), policy(false, Some(""), 100).unwrap());
}

#[test]
fn hit_requires_current_bytes_and_matching_clean_verdict() {
    let temp = Temp::new();
    let path = temp.0.join("example.txt");
    let (rules, _) = yara::compile("rule Demo { strings: $m = \"XYZ\" condition: $m }").unwrap();
    let check = |cache: &Cache| {
        let mut worker = yara::Worker::new(Some(&rules));
        hash_file(&path, &mut [0u8; 64], 4096, false, &mut worker, &mut None, Some(cache), || true).unwrap()
    };
    fs::write(&path, b"abc").unwrap();
    let first = temp.cache([1;32]);
    assert!(matches!(check(&first), HashResult::Completed { .. }));
    assert_eq!(first.save().unwrap(), 1);
    let mut next = temp.cache([1;32]);
    assert!(matches!(check(&next), HashResult::Cached { bytes: 3 }));
    fs::write(&path, b"XYZ").unwrap();
    // Simulate identical metadata even on a high-resolution filesystem.
    let id = next.identity(&path, &fs::metadata(&path).unwrap()).unwrap();
    next.previous.insert(id, (Sha256::digest(b"abc").into(), timestamp()+DAY));
    assert!(matches!(check(&next), HashResult::Completed {
        yara: yara::Verdict::Checked(names), ..
    } if names == ["Demo"]));
    assert_eq!(next.save().unwrap(), 0);
    fs::write(&path, b"PK\x03\x04").unwrap();
    assert!(matches!(check(&next), HashResult::Completed { archive: Some(_), .. }));
    assert_eq!(next.save().unwrap(), 0);
}

#[test]
fn archive_names_and_large_files_are_ineligible() {
    let temp = Temp::new();
    let cache = temp.cache([1;32]);
    let path = temp.0.join("sample.txt");
    let file = fs::File::create(&path).unwrap();
    for ext in ["ZIP", "7z", "Rar"] {
        assert!(cache.identity(&path.with_extension(ext), &file.metadata().unwrap()).is_none());
    }
    file.set_len(yara::LIMIT as u64 + 1).unwrap();
    assert!(cache.identity(&path, &file.metadata().unwrap()).is_none());
}

#[test]
fn count_tracks_insert_and_clear() {
    let db = connect(std::path::Path::new(":memory:")).unwrap();
    assert_eq!(entry_count(&db).unwrap(), 0_i64);
    db.execute(
        "INSERT INTO clean_v1 VALUES (zeroblob(32), zeroblob(32), zeroblob(32), 0)",
        [],
    ).unwrap();
    assert_eq!(entry_count(&db).unwrap(), 1_i64);
    db.execute("DELETE FROM clean_v1", []).unwrap();
    assert_eq!(entry_count(&db).unwrap(), 0_i64);
}

#[test]
fn load_ignores_incomplete_cache_keys() {
    let temp = Temp::new();
    let cache = temp.cache([1; 32]);
    cache.remember([2; 32], [3; 32]);
    cache.save().unwrap();
    let db = connect(&cache.db).unwrap();
    db.execute("INSERT INTO clean_v1 VALUES (zeroblob(1), zeroblob(32), ?1, ?2)",
        params![&cache.scope[..], timestamp()]).unwrap();
    let loaded = temp.cache([1; 32]);
    assert_eq!(loaded.previous.len(), 1);
    assert_eq!(loaded.candidate(&[2; 32]), Some(&[3; 32]));
}

#[test]
fn cache_connection_uses_private_storage_settings() {
    let temp = Temp::new();
    let db = connect(&temp.0.join("privacy.db")).unwrap();
    for (name, expected) in [("trusted_schema", 0), ("secure_delete", 1)] {
        let actual: i64 = db.pragma_query_value(None, name, |row| row.get(0)).unwrap();
        assert_eq!(actual, expected, "{name}");
    }
}

#[test]
fn trim_removes_only_excess_rows_in_stable_age_order() {
    let mut db = connect(std::path::Path::new(":memory:")).unwrap();
    let tx = db.transaction().unwrap();
    for (key, age) in [(1_u8, 3_i64), (2, 1), (3, 3), (4, 2)] {
        tx.execute("INSERT INTO clean_v1 VALUES (?1, zeroblob(32), zeroblob(32), ?2)",
            params![&[key; 32][..], age]).unwrap();
    }
    trim_cache(&tx, 5).unwrap();
    assert_eq!(entry_count(&tx).unwrap(), 4);
    trim_cache(&tx, 2).unwrap();
    assert_eq!(entry_count(&tx).unwrap(), 2);
    trim_cache(&tx, 1).unwrap();
    let remaining: Vec<u8> = tx.query_row("SELECT identity FROM clean_v1", [], |r| r.get(0)).unwrap();
    assert_eq!(remaining, vec![3_u8; 32]);
    tx.commit().unwrap();
}
