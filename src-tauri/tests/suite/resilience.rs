use super::*;

#[test]
fn backup_is_independent_and_missing_sources_are_never_created() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    std::fs::create_dir(&dir).unwrap();
    let source = dir.join("soap.db");
    assert!(inspect(&source, true).is_err());
    assert!(!source.exists());
    let db = Connection::open(&source).unwrap();
    db.execute_batch("PRAGMA journal_mode=WAL; CREATE TABLE t(x); INSERT INTO t VALUES(1);").unwrap();
    inspect(&source, true).unwrap();
    db.execute("DELETE FROM t", []).unwrap();
    drop(db);
    std::fs::remove_file(&source).unwrap();
    let copy = std::fs::read_dir(&dir).unwrap().map(|e| e.unwrap().path())
        .find(|p| p.extension().is_some_and(|x| x == "db")).unwrap();
    let n: i64 = checked(&copy).unwrap().query_row("SELECT x FROM t", [], |r| r.get(0)).unwrap();
    assert_eq!(n, 1);
    std::fs::remove_dir_all(dir).unwrap();
}
