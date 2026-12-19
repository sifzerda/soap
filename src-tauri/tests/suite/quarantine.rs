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
