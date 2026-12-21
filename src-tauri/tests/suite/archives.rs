use super::*;

#[test]
fn reads_headers_without_relying_on_extensions() {
    assert!(matches!(header(b"PK\x03\x04"), Some(Format::Zip)));
    assert!(matches!(header(b"PK\x05\x06"), Some(Format::Zip)));
    assert!(matches!(header(b"Rar!\x1a\x07\0"), Some(Format::Rar)));
    assert!(matches!(header(b"Rar!\x1a\x07\x01\0"), Some(Format::Rar)));
    assert!(matches!(header(b"7z\xbc\xaf\x27\x1c"), Some(Format::SevenZip)));
    assert!(header(b"PK").is_none());
    assert!(header(b"Rar!\x1a\x07").is_none());
}

#[test]
fn archive_outcomes_are_disjoint_and_progress_omits_paths() {
    let mut s = Stats::default();
    let path = Path::new("demo.ZIP");
    s.observe(Path::new("renamed.bin"), Some(Format::SevenZip), &ClamOutcome::Disabled);
    s.observe(path, None, &ClamOutcome::Excluded);
    s.observe(path, None, &ClamOutcome::Error("offline".into()));
    s.skipped(path, "too large");
    s.skipped(Path::new("notes.txt"), "unrelated");
    for v in [
        ClamVerdict::Found("sample".into()), ClamVerdict::NoMatch,
        ClamVerdict::LimitExceeded("cap".into()), ClamVerdict::Encrypted("zip".into()),
    ] {
        s.observe(path, None, &ClamOutcome::Verdict(v));
    }
    assert_eq!((s.total, s.unchecked, s.matches, s.no_match, s.encrypted, s.limited), (8,4,1,1,1,1));
    assert!(s.details[0].by_header);
    assert_eq!(s.snapshot().total, 8);
    assert!(s.snapshot().details.is_empty());
    assert_eq!(serde_json::to_value(&s).unwrap()["noMatch"], 1);
}

#[test]
fn encrypted_container_is_a_coverage_warning() {
    use crate::detection::{inspect_file, models::DetectionStats, yara};
    let mut stats = DetectionStats::default();
    inspect_file(Path::new("sample.rar"), [0;32], 42,
        ClamOutcome::Verdict(ClamVerdict::Encrypted("Heuristics.Encrypted.RAR".into())),
        yara::Verdict::Disabled, &mut stats);
    assert_eq!(stats.clamav.limited, 1);
    assert_eq!(stats.malware_count, 0);
    assert!(stats.detections.is_empty());
}

#[test]
fn important_details_replace_routine_results_at_the_cap() {
    let mut stats = Stats::default();
    let ok = ClamOutcome::Verdict(ClamVerdict::NoMatch);
    for _ in 0..201 {
        stats.observe(Path::new("sample.zip"), None, &ok);
    }
    stats.observe(Path::new("later.rar"), None,
        &ClamOutcome::Verdict(ClamVerdict::Found("sample".into())));
    assert_eq!((stats.total, stats.details.len()), (202, 200));
    assert!(stats.details.iter().any(|row| row.path == "later.rar"));
}
