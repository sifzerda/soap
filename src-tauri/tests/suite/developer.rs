use super::*;

#[test]
fn project_analysis_counts_only_selected_output_and_respects_limits() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let out = dir.join("target");
    fs::create_dir_all(&out).unwrap();
    fs::write(dir.join("source.rs"), "keep").unwrap();
    fs::write(out.join("output.bin"), b"abc").unwrap();
    fs::write(out.join("excluded.txt"), b"ignore").unwrap();
    let rules = Exclusions::compile(vec![Rule::Extension("txt".into())]).unwrap();
    let mut budget = 100;
    let rows: Vec<_> = project_roots(&dir).into_iter().filter_map(|(label, path)|
        measure(path, label, &rules, &mut budget)).collect();
    assert_eq!(rows.len(), 1);
    assert_eq!((rows[0].files, rows[0].bytes, rows[0].skipped), (1,3,1));
    budget = 0;
    assert!(measure(out.clone(), "Rust", &rules, &mut budget).unwrap().partial);
    assert!(out.join("output.bin").exists());
    assert!(dir.join("source.rs").exists());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn diagnostic_log_rules_exclude_configuration_and_credentials() {
    assert!(Category::NpmLogs.accepts(Path::new("2025-03-09T14_02_26_001Z-debug-0.log")));
    assert!(Category::VsLogs.accepts(Path::new("servicehub.log")));
    for name in ["credentials.toml", ".npmrc", "token.key", "source.rs", ".env", "notes.log.exe"] {
        assert!(!Category::NpmLogs.accepts(Path::new(name)));
        assert!(!Category::VsLogs.accepts(Path::new(name)));
    }
}

#[test]
fn disk_report_is_bounded_and_excludes_private_files() {
    let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(root.join("nested")).unwrap();
    for i in 1..=30 {
        fs::write(root.join(format!("nested/{i}.JPG")), vec![0u8; i]).unwrap();
    }
    fs::write(root.join("private.txt"), [1u8; 500]).unwrap();
    let rules = Exclusions::compile(vec![Rule::Extension("txt".into())]).unwrap();
    let report = analyse(root.clone(), &rules, 100).unwrap();
    assert_eq!(report.groups["Images"], (465, 30));
    assert_eq!(report.summary.bytes, 465);
    assert_eq!(report.folder_count, 1);
    assert_eq!(report.folders, vec![(465, "nested".to_owned(), 30)]);
    assert_eq!(report.direct, (0, 0));
    assert_eq!(report.by_type["Images"], report.largest);
    assert_eq!(report.largest.len(), 25);
    assert_eq!(report.largest[0].0, 30);
    assert_eq!(report.largest[24].0, 6);
    assert!(analyse(root.clone(), &rules, 1).unwrap().summary.partial);
    assert_eq!(fs::read(root.join("private.txt")).unwrap().len(), 500);
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn disk_rollup_keeps_nested_files_and_small_categories() {
    let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(root.join("media").join("clips")).unwrap();
    for n in 0..26 {
        fs::write(root.join("media").join("clips").join(format!("{n}.mp4")), [1; 10]).unwrap();
    }
    fs::write(root.join("notes.pdf"), [0; 3]).unwrap();
    let rules = Exclusions::compile(vec![]).unwrap();
    let report = analyse(root.clone(), &rules, 100).unwrap();
    assert_eq!(report.direct, (3, 1));
    assert_eq!(report.folders, vec![(260, "media".to_owned(), 26)]);
    assert_eq!(report.by_type["Documents"], vec![(3, "notes.pdf".to_owned())]);
    assert_eq!(report.by_type["Video"].len(), 25);
    assert_eq!(report.summary.bytes, 263);
    fs::remove_dir_all(root).unwrap();
}
