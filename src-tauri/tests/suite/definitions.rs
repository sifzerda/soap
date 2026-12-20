use super::*;
#[test]
fn selects_latest_and_detects_payload_changes() {
    let root = std::env::temp_dir().join(format!(
        "soap-db-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    let dir = root.join("database");
    fs::create_dir_all(&dir).unwrap();
    let write = |file: &str, v: u32, payload: &str| {
        let header = format!("ClamAV-VDB:date:{v}:123:1:hash:sig:builder:1700000000");
        fs::write(dir.join(file), format!("{header:<512}{payload}")).unwrap();
    };
    for file in ["main.cvd", "daily.cvd", "bytecode.cvd"] {
        write(file, 1, "abc")
    }
    write("daily.cld", 2, "abc");
    let info = inspect(&root).unwrap();
    assert_eq!(info.databases.len(), 3);
    assert_eq!(info.databases[1].file, "daily.cld");
    assert_eq!(info.databases[1].signatures, 123);
    let before = fingerprint(&root).unwrap();
    write("daily.cld", 2, "xyz");
    assert_ne!(fingerprint(&root).unwrap(), before);
    write("daily.cld", 2, "");
    assert_eq!(inspect(&root).unwrap().invalid, vec!["daily.cld"]);
    assert!(fingerprint(&root).is_err());
    fs::remove_dir_all(root).unwrap();
}
#[test]
fn malformed_counts_fail_closed() {
    let file = std::env::temp_dir().join(format!("soap-count-{}", std::process::id()));
    let line = "ClamAV-VDB:date:1:invalid:1:hash:sig:builder:1700000000";
    fs::File::create_new(&file).unwrap();
    fs::write(&file, format!("{line:<512}payload")).unwrap();
    assert!(header(&file).is_none());
    fs::remove_file(file).unwrap();
}
