use super::*;

const REPORT: &str = r#"{"files":7,"cancelled":false,"detection":{"malwareCount":1,"testCount":0,"detections":[{"name":"first"},{"name":"second","path":"C:\\demo","hash":"abcdef","size":123}]}}"#;

#[test]
fn pagination_and_literal_search_stay_consistent() {
    let mut db = open(":memory:".into()).unwrap();
    for i in 1..=52 {
        let kind = if i % 2 == 0 { "Custom" } else { "quick" };
        insert(&mut db, kind, 100 - i, 101 - i, "C:\\100%_Folder", REPORT).unwrap();
    }
    for (number, count, first) in [(0, 25, 52), (1, 25, 27), (2, 2, 2)] {
        let p = page(&mut db, "  ", number).unwrap();
        assert_eq!(
            (p.total, p.entries.len(), p.entries[0].id),
            (52, count, first)
        );
    }
    let p = page(&mut db, " CUSTOM ", 1).unwrap();
    assert_eq!((p.total, p.entries.len(), p.entries[0].id), (26, 1, 2));
    assert_eq!(page(&mut db, "%_folder", 0).unwrap().total, 52);
    assert_eq!(page(&mut db, "' OR 1=1 --", 0).unwrap().total, 0);
    assert!(page(&mut db, "", u32::MAX).unwrap().entries.is_empty());
}

#[test]
fn quarantine_selects_only_the_requested_object() {
    let mut db = open(":memory:".into()).unwrap();
    insert(&mut db, "custom", 1, 2, "root", REPORT).unwrap();
    let selected: serde_json::Value =
        serde_json::from_str(&finding(&mut db, 1, 1).unwrap()).unwrap();
    let full: serde_json::Value = serde_json::from_str(REPORT).unwrap();
    assert_eq!(selected, full["detection"]["detections"][1]);
    assert!(finding(&mut db, 1, 2).is_err());
    assert!(finding(&mut db, 1, usize::MAX).is_err());
    assert!(finding(&mut db, 2, 0).is_err());
    insert(
        &mut db,
        "bad",
        1,
        2,
        "root",
        r#"{"detection":{"detections":["{}"]}}"#,
    )
    .unwrap();
    assert!(finding(&mut db, 2, 0).is_err());
    assert_eq!(report(&mut db, 1).unwrap(), REPORT);
}

#[test]
fn failed_initialisation_retries_and_success_reuses_connection() {
    let state = Database::default();
    assert!(state.with(|| Err(AppError::NoProfile), |_| Ok(())).is_err());
    state
        .with(
            || Ok(":memory:".into()),
            |db| insert(db, "quick", 1, 2, "root", REPORT),
        )
        .unwrap();
    assert_eq!(
        state
            .with(|| panic!("reopened"), |db| report(db, 1))
            .unwrap(),
        REPORT
    );
}

#[test]
fn stage_five_history_survives_reopen_and_append() {
    let path = std::env::temp_dir().join(format!(
        "soap-db-test-{}-{}.db",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    {
        let old = Connection::open(&path).unwrap();
        old.execute_batch(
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
        )
        .unwrap();
        old.execute(
            "INSERT INTO scans VALUES(41,'full',1,2,'root',?1)",
            [REPORT],
        )
        .unwrap();
    }
    {
        let mut db = open(path.clone()).unwrap();
        assert_eq!(report(&mut db, 41).unwrap(), REPORT);
        let p = page(&mut db, "", 0).unwrap();
        let entry = &p.entries[0];
        assert_eq!(
            (
                entry.files,
                entry.cancelled,
                entry.malware_count,
                entry.test_count
            ),
            (7, false, 1, 0)
        );
        insert(&mut db, "quick", 3, 4, "root", REPORT).unwrap();
    }
    let mut db = open(path.clone()).unwrap();
    assert_eq!(report(&mut db, 41).unwrap(), REPORT);
    assert_eq!(page(&mut db, "", 0).unwrap().entries[0].id, 42);
    drop(db);
    std::fs::remove_file(path).unwrap();
}

#[test]
fn concurrent_history_requests_share_the_same_database() {
    let state = Database::default();
    std::thread::scope(|scope| {
        for i in 0..8 {
            let shared = &state;
            scope.spawn(move || {
                shared
                    .with(
                        || Ok(":memory:".into()),
                        |db| insert(db, "custom", i, i + 1, "root", REPORT),
                    )
                    .unwrap();
                let result = shared
                    .with(|| panic!("reopened"), |db| page(db, "", 0))
                    .unwrap();
                assert_eq!(result.entries.len() as i64, result.total);
            });
        }
    });
    assert_eq!(
        state
            .with(|| panic!("reopened"), |db| page(db, "", 0))
            .unwrap()
            .total,
        8
    );
}

#[test]
fn failed_query_releases_transaction_for_next_request() {
    let mut db = open(":memory:".into()).unwrap();
    insert(&mut db, "bad", 1, 2, "root", "{").unwrap();
    assert!(page(&mut db, "", 0).is_err());
    assert!(db.is_autocommit());
    insert(&mut db, "valid", 1, 2, "root", REPORT).unwrap();
    assert_eq!(page(&mut db, "valid", 0).unwrap().total, 1);
}

#[test]
fn connection_policy_is_applied_on_open() {
    let db = open(":memory:".into()).unwrap();
    for (name, expected) in [("foreign_keys", 1), ("trusted_schema", 0), ("secure_delete", 1)] {
        let actual: i64 = db.pragma_query_value(None, name, |row| row.get(0)).unwrap();
        assert_eq!(actual, expected, "{name}");
    }
}

#[test]
fn history_totals_handle_exact_boundaries_and_empty_later_pages() {
    let mut db = open(":memory:".into()).unwrap();
    for i in 0..PAGE_SIZE {
        insert(&mut db, "quick", i, i + 1, "root", REPORT).unwrap();
    }
    for search in ["", " QUICK "] {
        let first = page(&mut db, search, 0).unwrap();
        assert_eq!(first.total, PAGE_SIZE);
        assert_eq!(first.entries.len(), PAGE_SIZE as usize);
        assert_eq!(page(&mut db, search, 1).unwrap().total, PAGE_SIZE);
    }
    insert(&mut db, "quick", 30, 31, "root", REPORT).unwrap();
    let last = page(&mut db, "quick", 1).unwrap();
    assert_eq!(last.total, PAGE_SIZE + 1);
    assert_eq!(last.entries.len(), 1);
    assert_eq!(page(&mut db, "quick", u32::MAX).unwrap().total, PAGE_SIZE + 1);
}
