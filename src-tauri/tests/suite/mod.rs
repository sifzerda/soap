use crate::detection::{
    hasher::ClamOutcome,
    inspect_file,
    models::DetectionStats,
    yara::{self, Verdict, Worker},
};
use std::path::Path;

const TEST_HASH: &str = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f";

#[test]
fn report_preserves_frontend_field_names_and_test_category() {
    let mut stats = DetectionStats::default();
    inspect_file(
        Path::new("test.txt"),
        hex::FromHex::from_hex(TEST_HASH).unwrap(),
        68,
        ClamOutcome::Disabled,
        Verdict::Disabled,
        &mut stats,
    );
    let json = serde_json::to_value(stats).unwrap();
    assert_eq!(json["bytesHashed"], 68);
    assert_eq!(json["testCount"], 1);
    assert_eq!(json["malwareCount"], 0);
    assert_eq!(json["detections"][0]["category"], "test");
    assert_eq!(json["yara"]["matchedFiles"], 0);
    assert_eq!(json["clamav"]["available"], false);
}

#[test]
fn details_are_bounded_but_totals_keep_growing() {
    let mut stats = DetectionStats::default();
    for i in 0..1001 {
        inspect_file(
            Path::new(&format!("{i}.txt")),
            hex::FromHex::from_hex(TEST_HASH).unwrap(),
            68,
            ClamOutcome::Disabled,
            Verdict::Checked(vec!["Rule".into()]),
            &mut stats,
        );
    }
    assert_eq!(stats.detections.len(), 1000);
    assert_eq!(stats.test_count, 1001);
    assert_eq!(stats.yara.matched_files, 1001);
    assert_eq!(stats.bytes_hashed, 1001 * 68);
}

#[test]
fn two_engines_report_one_file() {
    let path = Path::new("test.txt");
    let mut stats = DetectionStats::default();
    inspect_file(
        path,
        hex::FromHex::from_hex(TEST_HASH).unwrap(),
        68,
        ClamOutcome::Disabled,
        Verdict::Checked(vec!["Fixture".into()]),
        &mut stats,
    );
    assert_eq!(stats.detections.len(), 1);
    assert_eq!(stats.detections[0].source, "Soap SHA-256 + YARA-X");
    assert_eq!(
        (
            stats.test_count,
            stats.malware_count,
            stats.yara.matched_files
        ),
        (1, 0, 1)
    );
}

#[test]
fn reused_worker_clears_data_after_match_and_exclusion() {
    let (rules, _) = yara::compile("").unwrap();
    let mut worker = Worker::new(Some(&rules));
    worker.begin(25);
    worker.push(b"SOAP-YARAX-");
    worker.push(b"SAFE-TEST-2026");
    assert!(matches!(worker.finish(), Verdict::Checked(names) if names == ["Soap_Demo"]));
    worker.begin(yara::LIMIT as u64 + 1);
    assert!(matches!(worker.finish(), Verdict::Excluded));
    worker.begin(0);
    assert!(matches!(worker.finish(), Verdict::Checked(names) if names.is_empty()));
}

#[test]
fn failed_rule_scan_is_recorded_separately() {
    let mut stats = DetectionStats::default();
    inspect_file(
        Path::new("fixture"),
        [0; 32],
        0,
        ClamOutcome::Disabled,
        Verdict::Failed("timeout".into()),
        &mut stats,
    );
    assert_eq!(stats.yara.errors, 1);
    assert_eq!(stats.yara.last_error.as_deref(), Some("timeout"));
    assert_eq!(stats.yara.scanned, 0);
    assert!(stats.detections.is_empty());
}

#[test]
fn three_engines_keep_one_finding_and_ordered_evidence() {
    use crate::clamav::stream::ClamVerdict;
    let mut stats = DetectionStats::default();
    inspect_file(
        Path::new("fixture"),
        hex::FromHex::from_hex(TEST_HASH).unwrap(),
        68,
        ClamOutcome::Verdict(ClamVerdict::Found("Clam test".into())),
        Verdict::Checked(vec!["One".into(), "Two".into()]),
        &mut stats,
    );
    assert_eq!(
        (stats.hashed, stats.test_count, stats.malware_count),
        (1, 1, 0)
    );
    assert_eq!((stats.clamav.matches, stats.yara.matched_files), (1, 1));
    assert_eq!(stats.detections.len(), 1);
    let item = &stats.detections[0];
    assert_eq!(item.hash, TEST_HASH);
    assert_eq!(item.source, "Soap SHA-256 + ClamAV + YARA-X");
    assert_eq!(
        item.name,
        "EICAR Antivirus Test File / Clam test / One, Two"
    );
}
