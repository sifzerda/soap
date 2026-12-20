use super::*;

#[test]
fn scan_request_decodes_frontend_fields() {
    for (name, origin) in [
        ("manual", ScanOrigin::Manual),
        ("scheduled", ScanOrigin::Scheduled),
        ("explorer", ScanOrigin::Explorer),
    ] {
        let options:ScanOptions=serde_json::from_value(serde_json::json!({
            "exclusions":[{"kind":"extension","value":"log"}],
            "scanType":"custom", "origin":name,"customPath":"C:\\Example",
            "performance":"balanced","maxFileSizeMb":100,"enableClamav":true,"autoStart":false,"yaraSource":""
        })).unwrap();
        assert_eq!(options.origin, origin);
        assert_eq!(options.exclusions.len(), 1);
        assert!(matches!(options.scan_type, ScanType::Custom));
        assert!(matches!(options.performance, PerformanceMode::Balanced));
        assert_eq!(options.custom_path.as_deref(), Some(r"C:\Example"));
        assert_eq!(options.max_file_size_mb, 100);
        assert!(options.enable_clamav && !options.auto_start);
        assert_eq!(options.yara_source.as_deref(), Some(""));
    }
}

#[test]
fn unknown_scan_origin_is_rejected() {
    assert!(serde_json::from_str::<ScanOrigin>(r#""unknown""#).is_err());
}

#[test]
fn unknown_scan_fields_are_rejected() {
    let mut request = serde_json::json!({
        "scanType": "quick", "origin": "manual", "performance": "balanced",
        "maxFileSizeMb": 100, "enableClamav": false, "autoStart": false
    });
    assert!(serde_json::from_value::<ScanOptions>(request.clone()).is_ok());
    request["extraField"] = serde_json::json!(true);
    assert!(serde_json::from_value::<ScanOptions>(request).is_err());
}
