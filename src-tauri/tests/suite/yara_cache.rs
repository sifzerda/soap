use super::*;

#[test]
fn validation_and_scanning_share_rules_but_never_counters() {
    let mut cache = None;
    let (a, mut info) = compile_cached("", &mut cache).unwrap();
    info.scanned += 1;
    info.last_error = Some("previous".into());
    let (b, next) = compile_cached(DEMO, &mut cache).unwrap();
    assert!(Arc::ptr_eq(&a, &b));
    assert!(info.demo && !next.demo);
    assert_eq!(next.scanned, 0);
    assert!(next.last_error.is_none());
    assert_eq!(info.fingerprint, next.fingerprint);
}

#[test]
fn failed_edits_are_rejected_and_valid_edits_replace_the_cache() {
    let mut cache = None;
    let (first, _) = compile_cached("", &mut cache).unwrap();
    assert!(compile_cached("bad rule", &mut cache).is_err());
    assert!(compile_cached(&" ".repeat(65537), &mut cache).is_err());
    assert!(Arc::ptr_eq(
        &first,
        &compile_cached("", &mut cache).unwrap().0
    ));
    let (second, _) = compile_cached("rule Other { condition: true }", &mut cache).unwrap();
    assert!(!Arc::ptr_eq(&first, &second));
    let mut worker = Worker::new(Some(&second));
    worker.begin(1);
    worker.push(b"x");
    assert!(matches!(worker.finish(), Verdict::Checked(names) if names==["Other"]));
    assert_eq!(Arc::strong_count(&first), 1);
}

#[test]
fn worker_reuses_capacity_and_resets_after_oversize_input() {
    let (rules, _) = compile("").unwrap();
    let mut worker = Worker::new(Some(&rules));
    worker.begin(1025);
    worker.push(b"partial");
    let capacity = worker.data.capacity();
    worker.begin(2048);
    assert_eq!(capacity, worker.data.capacity());
    assert!(worker.data.is_empty());
    worker.begin(LIMIT as u64 + 1);
    assert!(matches!(worker.finish(), Verdict::Excluded));
    worker.begin(0);
    assert!(matches!(worker.finish(),Verdict::Checked(names) if names.is_empty()));
}

#[test]
fn optional_pdf_review_rules_require_a_header_and_paired_markers() {
    let source = include_str!("../../../src/rules/pdf-review.yar");
    let (rules, stats) = compile_cached(source, &mut None).unwrap();
    assert_eq!(stats.rules, 2);
    let mut worker = Worker::new(Some(&rules));
    for (data, expected) in [
        ("%PDF-1.4 /OpenAction /JavaScript", vec!["Soap_PDF_OpenAction_With_Script"]),
        ("%PDF-1.7 /EmbeddedFile /Launch", vec!["Soap_PDF_Embedded_File_With_Launch"]),
        ("%PDF-1.4 /OpenAction", vec![]),
        ("%PDF-1.7 /EmbeddedFile", vec![]),
        ("plain text /OpenAction /JavaScript", vec![]),
    ] {
        worker.begin(data.len() as u64);
        worker.push(data.as_bytes());
        assert!(matches!(worker.finish(), Verdict::Checked(names) if names == expected));
    }
}

#[test]
fn small_files_release_large_buffers_without_losing_matches() {
    let (rules, _) = compile("").unwrap();
    let mut worker = Worker::new(Some(&rules));
    worker.begin(LIMIT as u64);
    for _ in 0..31 { worker.begin(8); }
    assert!(worker.data.capacity() >= LIMIT);
    let marker = b"SOAP-YARAX-SAFE-TEST-2026";
    worker.begin(marker.len() as u64);
    assert!(worker.data.capacity() <= 64 * 1024);
    worker.push(marker);
    assert!(matches!(worker.finish(), Verdict::Checked(names) if names == ["Soap_Demo"]));
}

#[test]
fn deferred_scanner_survives_cache_and_exclusion_transitions() {
    let (rules, _) = compile("").unwrap();
    let mut worker = Worker::new(Some(&rules));
    worker.begin(LIMIT as u64 + 1);
    assert!(matches!(worker.finish(), Verdict::Excluded));
    assert!(worker.scanner.is_none());
    worker.begin(LIMIT as u64);
    for _ in 0..32 {
        worker.skip();
    }
    assert!(worker.scanner.is_none());
    assert_eq!(worker.data.capacity(), 0);
    let marker = b"SOAP-YARAX-SAFE-TEST-2026";
    worker.begin(marker.len() as u64);
    worker.push(marker);
    assert!(matches!(worker.finish(), Verdict::Checked(names) if names == ["Soap_Demo"]));
    assert!(worker.scanner.is_some());
}

#[test]
fn disabled_worker_needs_no_file_storage() {
    let mut worker = Worker::new(None);
    worker.begin(LIMIT as u64);
    worker.push(b"abc");
    assert!(matches!(worker.finish(), Verdict::Disabled));
    assert_eq!(worker.data.capacity(), 0);
}

#[test]
fn sustained_medium_inputs_release_oversized_capacity_after_a_burst() {
    let (rules, _) = compile("").unwrap();
    let mut worker = Worker::new(Some(&rules));
    let medium = 256 * 1024;
    worker.begin(LIMIT as u64);
    for _ in 0..31 {
        worker.begin(medium);
    }
    worker.begin(LIMIT as u64);
    for _ in 0..31 {
        worker.begin(medium);
    }
    assert!(worker.data.capacity() >= LIMIT);
    worker.begin(medium);
    assert!(worker.data.capacity() >= medium as usize);
    assert!(worker.data.capacity() < LIMIT);
    assert!(worker.data.is_empty());
}
