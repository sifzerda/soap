use super::*;
fn args(path: &str) -> Vec<String> {
    vec!["soap.exe".into(), "--scan".into(), path.into()]
}
#[test]
fn preserves_unicode_spaces_and_shell_characters() {
    let path = r"C:\Users\Demo\Résumé & notes (1).txt";
    assert_eq!(parse(&args(path)).unwrap().as_deref(), Some(path));
    assert_eq!(
        command(r"C:\Program Files\Soap\soap.exe"),
        r#""C:\Program Files\Soap\soap.exe" --scan "%1""#
    );
}
#[test]
fn rejects_ambiguous_and_nonlocal_targets() {
    for p in [
        "",
        r"C:\",
        r"\\server\private",
        r"\\?\C:\test",
        r"\\.\device",
        r"..\file",
        r"C:\a\..\b",
        r"C:\a:payload",
        r"C:\CON.txt",
        r"C:\*.txt",
        r"C:\foo.",
        r"C:\foo\",
        "C:\\x\" --flag",
    ] {
        assert!(parse(&args(p)).is_err(), "{p}");
    }
}
#[test]
fn only_explicit_single_target_requests_are_accepted() {
    let mut a = args(r"D:\Test");
    a.push("extra".into());
    assert!(parse(&a).is_err());
    assert!(parse(&a[..2]).is_err());
    assert!(parse(&a[..1]).unwrap().is_none());
    a[1] = "--other".into();
    assert!(parse(&a).unwrap().is_none());
}

#[test]
fn reveal_rejects_devices_streams_and_nonlocal_paths() {
    for path in [
        r"C:\COM¹.txt",
        r"C:\LPT²",
        r"C:\x:stream",
        r"\\server\file",
        r"C:\..\file",
        "https://example.org",
        "C:\\x\0.exe",
    ] {
        assert!(!valid(path), "{path}");
    }
    let long = format!("C:\\{}", "x".repeat(257));
    assert!(saved_file(long).unwrap_err().contains("too long"));
}

#[test]
fn reveal_requires_an_existing_regular_file() {
    let dir = std::env::temp_dir().join(format!(
        "soap-reveal-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir(&dir).unwrap();
    let file = dir.join("Résumé & notes (1).txt");
    assert!(verify_path(&dir, false).is_ok());
    assert!(verify_path(&dir, true).is_err());
    assert!(verify_path(&file, true).unwrap_err().contains("missing"));
    std::fs::write(&file, b"test").unwrap();
    verify_path(&file, true).unwrap();
    std::fs::remove_file(&file).unwrap();
    assert!(verify_path(&file, true).is_err());
    std::fs::remove_dir(dir).unwrap();
}
