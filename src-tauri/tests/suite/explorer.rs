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
