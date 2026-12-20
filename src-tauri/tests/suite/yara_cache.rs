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
