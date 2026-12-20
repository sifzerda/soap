use super::*;

#[test]
fn command_errors_are_plain_strings() {
    for error in [
        AppError::Busy("Scan in progress."),
        AppError::Invalid("Invalid selection."),
        AppError::ClamAv("Unable to connect.".into()),
        AppError::Rules("Invalid rule.".into()),
        AppError::Scanner("Unreadable path.".into()),
        AppError::NoProfile,
    ] {
        assert_eq!(
            serde_json::to_value(&error).unwrap(),
            serde_json::Value::String(error.to_string())
        );
    }
}

#[test]
fn storage_errors_keep_their_type_and_message() {
    let io = std::io::Error::other("Access denied");
    let error = AppError::from(io);
    assert!(matches!(error, AppError::Io(_)));
    assert_eq!(error.to_string(), "Access denied");
    let db = rusqlite::Error::QueryReturnedNoRows;
    let expected = db.to_string();
    let error = AppError::from(db);
    assert!(matches!(error, AppError::Database(_)));
    assert_eq!(error.to_string(), expected);
    let json = serde_json::from_str::<bool>("?").unwrap_err();
    let expected = json.to_string();
    let error = AppError::from(json);
    assert!(matches!(error, AppError::Json(_)));
    assert_eq!(error.to_string(), expected);
}
