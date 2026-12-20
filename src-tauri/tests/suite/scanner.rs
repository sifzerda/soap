use super::*;
use sha2::{Digest, Sha256};

struct Folder(PathBuf);
impl Folder {
    fn new() -> Self {
        let path = std::env::temp_dir().join(format!(
            "soap-workers-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&path).unwrap();
        Self(path)
    }
}
impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn run(
    paths: Vec<PathBuf>,
    mode: PerformanceMode,
    state: &AtomicU8,
    rules: Option<String>,
) -> ScanProgress {
    scan(
        paths,
        state,
        Channel::new(|_| Ok(())),
        mode,
        1,
        false,
        rules,
    )
    .unwrap()
}

#[test]
fn all_worker_counts_drain_the_last_partial_queue() {
    let root = Folder::new();
    let sub = root.0.join("nested");
    fs::create_dir(&sub).unwrap();
    for n in 0..267 {
        fs::write(sub.join(n.to_string()), [42; 17]).unwrap();
    }
    fs::write(root.0.join("empty"), []).unwrap();
    fs::File::create_new(root.0.join("oversized"))
        .unwrap()
        .set_len(1048577)
        .unwrap();
    for mode in [
        PerformanceMode::Low,
        PerformanceMode::Balanced,
        PerformanceMode::High,
    ] {
        let r = run(vec![root.0.clone()], mode, &AtomicU8::new(1), None);
        assert_eq!(
            (
                r.directories,
                r.files,
                r.errors,
                r.detection.hashed,
                r.detection.oversized
            ),
            (2, 269, 0, 268, 1)
        );
        assert_eq!(r.detection.bytes_hashed, 267 * 17);
        assert_eq!(r.total_bytes, 1048577 + 267 * 17);
    }
}

#[test]
fn detected_file_keeps_full_lowercase_hash_for_quarantine() {
    let root = Folder::new();
    let marker = b"SOAP-YARAX-SAFE-TEST-2026";
    fs::write(root.0.join("demo"), marker).unwrap();
    fs::write(root.0.join("clean"), b"no match").unwrap();
    let result = run(
        vec![root.0.clone()],
        PerformanceMode::High,
        &AtomicU8::new(1),
        Some(String::new()),
    );
    assert_eq!(result.detection.hashed, 2);
    assert_eq!(result.detection.detections.len(), 1);
    assert_eq!(
        result.detection.detections[0].hash,
        hex::encode(Sha256::digest(marker))
    );
}

#[test]
fn missing_targets_keep_accurate_bounded_errors() {
    let root = Folder::new();
    let targets = (0..125).map(|i| root.0.join(i.to_string())).collect();
    let report = run(targets, PerformanceMode::High, &AtomicU8::new(1), None);
    assert_eq!(report.errors, 125);
    assert_eq!(report.error_details.len(), MAX_ERROR_DETAILS);
    assert_eq!(report.detection.hashed, 0);
}

#[test]
fn cancellation_before_enumeration_does_not_start_hashing() {
    let root = Folder::new();
    fs::write(root.0.join("file"), b"sample").unwrap();
    let report = run(
        vec![root.0.clone()],
        PerformanceMode::Balanced,
        &AtomicU8::new(CANCELLED),
        None,
    );
    assert!(report.cancelled);
    assert_eq!(report.detection.hashed, 0);
}
