use super::*;
#[test]
fn file_target_never_scans_siblings_and_respects_limits() {
    let root = std::env::temp_dir().join(format!(
        "soap-single-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&root).unwrap();
    let file = root.join("only me.txt");
    fs::write(&file, b"abc").unwrap();
    fs::write(root.join("other.txt"), b"sibling").unwrap();
    let run = || {
        scan(
            vec![file.clone()],
            &AtomicU8::new(1),
            Channel::new(|_| Ok(())),
            PerformanceMode::Balanced,
            1,
            false,
            None,
            &Default::default(),
            None,
        )
        .unwrap()
    };
    let result = run();
    assert_eq!(
        (
            result.files,
            result.directories,
            result.detection.hashed,
            result.total_bytes
        ),
        (1, 0, 1, 3)
    );
    fs::write(&file, vec![0u8; 1048577]).unwrap();
    let result = run();
    assert_eq!(
        (result.detection.oversized, result.detection.hashed),
        (1, 0)
    );
    fs::remove_dir_all(root).unwrap();
}
