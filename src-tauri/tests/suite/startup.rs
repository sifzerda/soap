use super::*;
#[test]
fn startup_review_omits_arguments_and_ambiguous_targets() {
    assert_eq!(executable(r#""C:\Program Files\App.exe" --key private"#).as_deref(), Some(r"C:\Program Files\App.exe"));
    assert_eq!(executable(r"C:\Tools\App.EXE /q").as_deref(), Some(r"C:\Tools\App.EXE"));
    for input in [r"C:\Program Files\App.exe", r"\\server\share\App.exe", r"C:\a\..\x.exe",
        r"app.exe", r"%APPDATA%\App.exe", r"C:\file.lnk", r"C:\file:stream.exe"] {
        assert!(executable(input).is_none());
    }
}
