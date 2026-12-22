use super::*;
use std::time::Duration;

#[test]
fn preview_only_lists_old_unprotected_tmp_files() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(dir.join("nested.tmp")).unwrap();
    for name in ["sample.TMP", "keep.txt", "exclude.tmp", "nested.tmp/inner.tmp"] {
        fs::write(dir.join(name), b"sample").unwrap();
    }
    let rules = Exclusions::compile(vec![Rule::File(dir.join("exclude.tmp").display().to_string())]).unwrap();
    let now = SystemTime::now();
    assert!(inspect(&dir, 7, &rules, now, Category::Temp).unwrap().items.is_empty());
    assert!(inspect(&dir, 0, &rules, now, Category::Temp).is_err());
    let later = now + Duration::from_secs(8 * DAY);
    let report = inspect(&dir, 7, &rules, later, Category::Temp).unwrap();
    assert_eq!(report.items.len(), 1);
    assert_eq!(report.items[0].name, "sample.TMP");
    assert_eq!(fs::read(dir.join("sample.TMP")).unwrap(), b"sample");
    let blocked = Exclusions::compile(vec![Rule::Folder(dir.display().to_string())]).unwrap();
    assert!(inspect(&dir, 7, &blocked, later, Category::Temp).is_err());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn cleanup_binds_the_selection_and_checks_for_changes() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir(&dir).unwrap();
    let path = dir.join("test.temp");
    fs::write(&path, b"sample").unwrap();
    let rules = Exclusions::default();
    let now = SystemTime::now() + Duration::from_secs(8 * DAY);
    let report = inspect(&dir, 7, &rules, now, Category::Temp).unwrap();
    let plan = Snapshot { browser: None, root: dir.clone(), category: Category::Temp, items: report.items, token: report.token, when: Instant::now() };
    assert!(valid_selection(&plan, &plan.token, &[0], "RECYCLE 1"));
    assert!(!valid_selection(&plan, "stale", &[0], "RECYCLE 1"));
    assert!(!valid_selection(&plan, &plan.token, &[0,0], "RECYCLE 2"));
    assert!(!valid_selection(&plan, &plan.token, &[1], "RECYCLE 1"));
    assert!(!valid_selection(&plan, &plan.token, &[0], "RECYCLE 2"));
    fs::write(&path, b"changed").unwrap();
    assert!(unchanged(&plan, &plan.items[0], &rules).is_none());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn cleanup_categories_are_narrow() {
    assert!(Category::Thumbnails.accepts(Path::new("thumbcache_32.db")));
    assert!(!Category::Thumbnails.accepts(Path::new("other.db")));
    assert!(Category::Dumps.accepts(Path::new("demo.DMP")));
    assert!(Category::Reports.accepts(Path::new("Report.wer")));
    assert!(!Category::Temp.accepts(Path::new("report.pdf")));
}
