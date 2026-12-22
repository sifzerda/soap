use super::*;
struct Fixture(Vault, PathBuf);
impl Fixture {
    fn new() -> Self {
        let home = std::env::temp_dir().join(Uuid::new_v4().to_string());
        let root = home.join("vault");
        fs::create_dir_all(&root).unwrap();
        fs::create_dir(home.join("Downloads")).unwrap();
        let p = home.join("Downloads/sample.txt");
        fs::write(&p, b"abc").unwrap();
        Self(Vault { home, root }, p)
    }
    fn save(&self) -> io::Result<()> {
        self.0.isolate(
            Finding {
                path: self.1.clone(),
                name: "fixture".into(),
                size: 3,
                hash: hex::encode(Sha256::digest(b"abc")),
            },
            1,
        )
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0.home);
    }
}
#[test]
fn round_trip_and_duplicate() {
    let f = Fixture::new();
    f.save().unwrap();
    assert!(!f.1.exists());
    assert!(f.save().is_err());
    let items = f.0.list().unwrap();
    assert_eq!(items.len(), 1);
    f.0.restore(items[0].id).unwrap();
    assert_eq!(fs::read(&f.1).unwrap(), b"abc");
    assert!(f.0.list().unwrap().is_empty());
}
#[test]
fn changed_source() {
    let f = Fixture::new();
    fs::write(&f.1, b"xyz").unwrap();
    assert!(f.save().is_err());
    assert!(f.1.exists());
}
#[test]
fn conflict_and_corruption() {
    let f = Fixture::new();
    f.save().unwrap();
    let id = f.0.list().unwrap()[0].id;
    fs::write(&f.1, b"new").unwrap();
    assert!(f.0.restore(id).is_err());
    assert_eq!(fs::read(&f.1).unwrap(), b"new");
    fs::remove_file(&f.1).unwrap();
    fs::write(f.0.data(id), b"xyz").unwrap();
    assert!(f.0.restore(id).is_err());
    assert!(!f.1.exists());
    assert!(f.0.data(id).exists());
}
#[test]
fn blocks_links_and_outside_paths() {
    let f = Fixture::new();
    for p in [
        "AppData/secret",
        "Downloads/../secret",
        "Downloads/file:stream",
        "Windows/System32/example",
    ] {
        assert!(f.0.check(&f.0.home.join(p)).is_err());
    }
    fs::hard_link(&f.1, f.0.home.join("alias")).unwrap();
    assert!(f.save().is_err());
}

fn isolated() -> (Fixture, Uuid, String) {
    let f = Fixture::new();
    f.save().unwrap();
    let item = f.0.list().unwrap().pop().unwrap();
    (f, item.id, item.finding.hash)
}

#[test]
fn removal_preserves_replacement_and_logs_once() {
    let (f, id, hash) = isolated();
    fs::write(&f.1, b"replacement").unwrap();
    f.0.remove(id, &hash, "DELETE", 2).unwrap();
    assert_eq!(fs::read(&f.1).unwrap(), b"replacement");
    assert!(f.0.list().unwrap().is_empty());
    assert!(f.0.restore(id).is_err());
    assert!(f.0.remove(id, &hash, "DELETE", 3).is_err());
    let log = f.0.removals().unwrap();
    assert_eq!(log.len(), 1);
    assert_eq!(log[0].item.id, id);
    assert_eq!(log[0].time, 2);
    assert_eq!(log[0].status, "Removed");
}

#[test]
fn removal_requires_confirmation_and_current_record() {
    let (f, id, hash) = isolated();
    assert!(f.0.remove(id, &hash, "delete", 2).is_err());
    assert!(f.0.remove(Uuid::new_v4(), &hash, "DELETE", 2).is_err());
    assert!(f.0.remove(id, "stale", "DELETE", 2).is_err());
    assert!(f.0.removals().unwrap().is_empty());
    f.0.restore(id).unwrap();
    assert!(f.0.remove(id, &hash, "DELETE", 3).is_err());
    assert_eq!(fs::read(&f.1).unwrap(), b"abc");
}

#[test]
fn removal_refuses_modified_payload() {
    let (f, id, hash) = isolated();
    fs::write(f.0.data(id), b"xyz").unwrap();
    assert!(f.0.remove(id, &hash, "DELETE", 2).is_err());
    assert_eq!(fs::read(f.0.data(id)).unwrap(), b"xyz");
}

#[test]
fn removal_refuses_hard_links() {
    let (f, id, hash) = isolated();
    fs::hard_link(f.0.data(id), &f.1).unwrap();
    assert!(f.0.remove(id, &hash, "DELETE", 2).is_err());
    assert!(f.0.data(id).exists());
}

#[test]
fn interrupted_removal_is_never_reported_as_completed() {
    let (f, id, _) = isolated();
    let row = Removal {
        item: f.0.read(id).unwrap(),
        time: 2,
        status: "Removed".into(),
    };
    fs::write(
        f.0.root.join("example.pending"),
        serde_json::to_vec(&row).unwrap(),
    )
    .unwrap();
    assert_eq!(f.0.removals().unwrap()[0].status, "Unconfirmed");
}

#[test]
fn verification_checks_contents_and_restore_destination_without_moving_data() {
    let f = Fixture::new();
    f.save().unwrap();
    let item = f.0.list().unwrap().pop().unwrap();
    let hash = &item.finding.hash;
    assert!(f.0.verify(item.id, hash, &f.1).unwrap().is_none());
    assert!(!f.1.exists());
    assert!(f.0.verify(item.id, "stale", &f.1).is_err());
    assert!(f.0.verify(item.id, hash, &f.1.with_extension("other")).is_err());
    fs::write(&f.1, b"keep").unwrap();
    assert!(f.0.verify(item.id, hash, &f.1).unwrap().is_some());
    assert_eq!(fs::read(&f.1).unwrap(), b"keep");
    fs::write(f.0.data(item.id), b"xyz").unwrap();
    assert!(f.0.verify(item.id, hash, &f.1).is_err());
    assert!(f.0.data(item.id).exists());
}

#[test]
fn quarantine_records_are_bounded_regular_files() {
    let fixture = Fixture::new();
    let path = fixture.0.root.join("record.json");
    fs::write(&path, b"{}").unwrap();
    let mut data = Vec::new();
    read_record(&path, &mut data).unwrap();
    assert_eq!(data, b"{}");
    assert!(read_record(&fixture.0.root, &mut data).is_err());
    File::create(&path).unwrap().set_len(RECORD_LIMIT + 1).unwrap();
    assert!(read_record(&path, &mut Vec::new()).is_err());
}

#[cfg(unix)]
#[test]
fn linked_quarantine_records_are_rejected() {
    let fixture = Fixture::new();
    let path = fixture.0.root.join("linked.json");
    std::os::unix::fs::symlink(&fixture.1, &path).unwrap();
    assert!(read_record(&path, &mut Vec::new()).is_err());
}

#[test]
fn limit_applies_to_serialized_quarantine_records() {
    assert!(encode_record(&"x".repeat(RECORD_LIMIT as usize)).is_err());
}

#[test]
fn record_buffer_reuse_drops_old_bytes_and_preserves_the_limit() {
    let fixture = Fixture::new();
    let path = fixture.0.root.join("record.json");
    let mut data = Vec::new();
    fs::write(&path, vec![b'x'; 4096]).unwrap();
    read_record(&path, &mut data).unwrap();
    let capacity = data.capacity();
    fs::write(&path, b"{}").unwrap();
    read_record(&path, &mut data).unwrap();
    assert_eq!(data, b"{}");
    assert_eq!(data.capacity(), capacity);
    File::create(&path).unwrap().set_len(RECORD_LIMIT + 1).unwrap();
    assert!(read_record(&path, &mut data).is_err());
    assert!(data.is_empty());
}
