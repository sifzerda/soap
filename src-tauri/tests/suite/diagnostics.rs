use super::*;

fn folder() -> PathBuf {
    std::env::temp_dir().join(format!(
        "soap-log-{}-{}",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ))
}

#[test]
fn private_fields_and_external_events_are_excluded() {
    let dir = folder();
    let subscriber = tracing_subscriber::registry().with(LocalLog(Mutex::new(dir.clone())));
    tracing::subscriber::with_default(subscriber, || {
        tracing::warn!(name: "external", target: "other", count=33u64);
        tracing::info!(name: "scan_finished", target: "soap", files=42u64, cancelled=false, path="secret", error=?String::from("private"), "raw text");
    });
    let text = fs::read_to_string(dir.join(ACTIVE)).unwrap();
    assert_eq!(text.lines().count(), 1);
    assert!(
        text.ends_with(" INFO scan_finished files=42 cancelled=false\n"),
        "{text}"
    );
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn rotation_keeps_only_one_previous_file() {
    let dir = folder();
    for row in [b"one", b"two", b"tri"] {
        append(&dir, row, 3).unwrap();
    }
    append(&dir, b"oversized", 3).unwrap();
    assert_eq!(fs::read(dir.join(ACTIVE)).unwrap(), b"tri");
    assert_eq!(fs::read(dir.join(BACKUP)).unwrap(), b"two");
    assert_eq!(fs::read_dir(&dir).unwrap().count(), 2);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn unavailable_log_directory_is_nonfatal() {
    let path = folder();
    fs::write(&path, b"untouched").unwrap();
    let subscriber = tracing_subscriber::registry().with(LocalLog(Mutex::new(path.clone())));
    tracing::subscriber::with_default(subscriber, || {
        tracing::warn!(name: "shutdown_failed", target: "soap", "");
    });
    assert_eq!(fs::read(&path).unwrap(), b"untouched");
    fs::remove_file(path).unwrap();
}
