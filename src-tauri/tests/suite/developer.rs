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
