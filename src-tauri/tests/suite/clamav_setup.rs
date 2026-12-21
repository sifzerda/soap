use super::*;

struct Temp(std::path::PathBuf);
impl Temp {
    fn new() -> Self {
        Self(std::env::temp_dir().join(format!("Soap setup {}", uuid::Uuid::new_v4())))
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn inspection_does_not_write_and_setup_is_repeatable() {
    let dir = Temp::new();
    assert_eq!(
        inspect(&dir.0).missing,
        ["database/", "logs/", "clamd.conf", "freshclam.conf"]
    );
    assert!(!dir.0.exists());
    assert_eq!(prepare(&dir.0).unwrap(), ["clamd.conf", "freshclam.conf"]);
    assert!(prepare(&dir.0).unwrap().is_empty());
    let check = inspect(&dir.0);
    assert!(
        check.missing.is_empty() && check.issues.is_empty(),
        "{check:?}"
    );
    for sub in ["database", "logs"] {
        assert!(dir.0.join(sub).is_dir());
    }
    let daemon = fs::read_to_string(dir.0.join("clamd.conf")).unwrap();
    assert!(daemon.contains("TCPAddr 127.0.0.1\nTCPSocket 3310\nForeground yes"));
    assert!(daemon.contains("StreamMaxLength 100M"));
    assert!(
        fs::read_to_string(dir.0.join("freshclam.conf"))
            .unwrap()
            .contains("DatabaseMirror database.clamav.net")
    );
}

#[test]
fn preserves_existing_settings_and_reports_problems() {
    let dir = Temp::new();
    fs::create_dir(&dir.0).unwrap();
    let file = dir.0.join("clamd.conf");
    fs::write(&file, "TCPAddr 0.0.0.0").unwrap();
    assert_eq!(prepare(&dir.0).unwrap(), ["freshclam.conf"]);
    assert_eq!(fs::read_to_string(&file).unwrap(), "TCPAddr 0.0.0.0");
    assert!(inspect(&dir.0).issues[0].contains("127.0.0.1"));
    fs::write(dir.0.join("freshclam.conf"), "Example\n").unwrap();
    assert_eq!(inspect(&dir.0).issues.len(), 2);
}

#[test]
fn wrong_database_directory_is_reported() {
    let dir = Temp::new();
    prepare(&dir.0).unwrap();
    fs::write(
        dir.0.join("freshclam.conf"),
        "DatabaseMirror database.clamav.net\nDatabaseDirectory elsewhere",
    )
    .unwrap();
    assert!(inspect(&dir.0).issues[0].contains("DatabaseDirectory"));
}

#[test]
fn unsafe_destination_does_not_create_configuration() {
    let dir = Temp::new();
    assert!(prepare(&dir.0.join("bad#name")).is_err());
    assert!(!dir.0.exists());
    fs::create_dir(&dir.0).unwrap();
    fs::write(dir.0.join("logs"), "keep").unwrap();
    assert!(prepare(&dir.0).is_err());
    assert!(!dir.0.join("clamd.conf").exists());
}

#[cfg(unix)]
#[test]
fn linked_directory_is_rejected() {
    let dir = Temp::new();
    let other = Temp::new();
    fs::create_dir(&dir.0).unwrap();
    fs::create_dir(&other.0).unwrap();
    std::os::unix::fs::symlink(&other.0, dir.0.join("database")).unwrap();
    assert!(prepare(&dir.0).is_err());
    assert!(!dir.0.join("clamd.conf").exists());
}

#[test]
fn repair_preserves_the_valid_file_and_backs_up_the_invalid_one() {
    let dir = Temp::new();
    prepare(&dir.0).unwrap();
    let updater = dir.0.join("freshclam.conf");
    let custom = format!("{}\n# keep me\n", fs::read_to_string(&updater).unwrap());
    fs::write(&updater, &custom).unwrap();
    let daemon = dir.0.join("clamd.conf");
    fs::write(&daemon, "Example\n").unwrap();
    let result = repair(&dir.0).unwrap();
    assert_eq!(result.len(), 1);
    assert_eq!(fs::read_to_string(updater).unwrap(), custom);
    let backup = fs::read_dir(&dir.0).unwrap().flatten()
        .find(|e| e.file_name().to_string_lossy().ends_with(".bak")).unwrap();
    assert_eq!(fs::read_to_string(backup.path()).unwrap(), "Example\n");
    assert!(inspect(&dir.0).issues.is_empty());
    assert!(repair(&dir.0).unwrap().is_empty());
    let text = fs::read_to_string(daemon).unwrap();
    assert!(text.contains("MaxRecursion 8\n"));
    assert!(text.contains("AlertEncryptedArchive yes"));
}

#[test]
fn repair_refuses_a_directory_in_place_of_a_config() {
    let dir = Temp::new();
    fs::create_dir_all(dir.0.join("clamd.conf")).unwrap();
    assert!(repair(&dir.0).is_err());
    assert!(dir.0.join("clamd.conf").is_dir());
}

#[test]
fn duplicate_database_directories_are_rejected_even_with_different_case() {
    let dir = Temp::new();
    prepare(&dir.0).unwrap();
    for name in ["clamd.conf", "freshclam.conf"] {
        assert_eq!(check_file(&dir.0, name), Ok(true));
        let path = dir.0.join(name);
        let mut text = fs::read_to_string(&path).unwrap();
        text.push_str("dAtAbAsEdIrEcToRy elsewhere\n");
        fs::write(path, text).unwrap();
        assert_eq!(check_file(&dir.0, name), Err("Use one DatabaseDirectory.".to_owned()));
    }
}
