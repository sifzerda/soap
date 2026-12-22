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
        &Default::default(),
        None,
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
        PerformanceMode::Adaptive,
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

#[test]
fn exclusions_prune_subtrees_before_hashing_and_cover_direct_targets() {
    use crate::scanner::exclusions::{Exclusions, Rule};
    let root = Folder::new();
    let excluded = root.0.join("cache");
    let sibling = root.0.join("cache-extra");
    fs::create_dir(&excluded).unwrap();
    fs::create_dir(&sibling).unwrap();
    let direct = excluded.join("test.txt");
    let exact = root.0.join("specific.txt");
    for file in [&direct, &exact, &sibling.join("specific.txt"), &root.0.join("mixed.LOG")] {
        fs::write(file, b"abc").unwrap();
    }
    let exclusions = Exclusions::compile(vec![
        Rule::Folder(excluded.to_str().unwrap().into()),
        Rule::File(exact.to_str().unwrap().into()),
        Rule::Extension(".log".into()),
    ]).unwrap();
    let check = |path| scan(
        vec![path], &AtomicU8::new(1), Channel::new(|_| Ok(())),
        PerformanceMode::Balanced, 1, false, None, &exclusions, None,
    ).unwrap();
    let result = check(root.0.clone());
    assert_eq!((result.files, result.detection.hashed, result.total_bytes), (1, 1, 3));
    assert_eq!((result.excluded_files, result.excluded_folders, result.skipped), (2, 1, 0));
    let json = serde_json::to_value(result).unwrap();
    assert_eq!(json["excludedFolders"], 1);
    assert_eq!(json["excludedFiles"], 2);
    for file in [direct, exact] {
        let result = check(file);
        assert_eq!((result.files, result.excluded_files, result.detection.hashed), (0, 1, 0));
    }
    assert_eq!(check(excluded).excluded_folders, 1);
}

#[test]
fn invalid_rules_are_rejected() {
    use crate::scanner::exclusions::{Exclusions, Rule};
    for value in ["", "*", ".tar.gz", "*.zip", ".", "a/b"] {
        assert!(Exclusions::compile(vec![Rule::Extension(value.into())]).is_err());
    }
    assert!(Exclusions::compile(vec![Rule::Folder("..".into())]).is_err());
    assert!(Exclusions::compile((0..257).map(|n| Rule::Extension(n.to_string())).collect()).is_err());
}

#[test]
fn renamed_empty_zip_is_visible_when_the_daemon_is_disabled() {
    let root = Folder::new();
    let mut zip = vec![0u8; 22];
    zip[..4].copy_from_slice(b"PK\x05\x06");
    fs::write(root.0.join("renamed.bin"), zip).unwrap();
    let result = run(vec![root.0.clone()], PerformanceMode::Low, &AtomicU8::new(1), None);
    let report = serde_json::to_value(result).unwrap();
    let archives = &report["detection"]["archives"];
    assert_eq!(archives["total"], 1);
    assert_eq!(archives["unchecked"], 1);
    assert_eq!(archives["details"][0]["format"], "Zip");
    assert_eq!(archives["details"][0]["byHeader"], true);
}

#[test]
fn extension_lookup_respects_ascii_and_full_length() {
    use crate::scanner::exclusions::{Exclusions, Rule};
    let rules = Exclusions::compile(vec![
        Rule::Extension("a".repeat(32)),
        Rule::Extension(".LoG".into()),
    ]).unwrap();
    assert!(rules.file(Path::new("sample.LOG")));
    assert!(rules.file(Path::new(&format!("sample.{}", "A".repeat(32)))));
    assert!(!rules.file(Path::new(&format!("sample.{}", "A".repeat(33)))));
    assert!(!rules.file(Path::new("sample.lög")));
    assert!(!rules.file(Path::new("sample")));
}

#[cfg(windows)]
#[test]
fn windows_exclusions_keep_verbatim_and_unc_equivalence() {
    use crate::scanner::exclusions::{Exclusions, Rule};
    let rules = Exclusions::compile(vec![
        Rule::File(r"C:/Temp/file.log".into()),
        Rule::Folder(r"\\server\share\cache".into()),
    ]).unwrap();
    assert!(rules.file(Path::new(r"\\?\C:\temp\FILE.LOG")));
    assert!(rules.under_folder(Path::new(r"\\?\UNC\server\share\CACHE\child")));
    assert!(!rules.under_folder(Path::new(r"\\server\share\cache-other")));
}
