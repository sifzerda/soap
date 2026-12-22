use super::*;

#[test]
fn matches_only_full_contents_and_obeys_limits() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(dir.join("nested")).unwrap();
    let mut data = vec![1u8; 65537];
    for name in ["a.bin", "nested/b.bin", "excluded.txt"] {
        fs::write(dir.join(name), &data).unwrap();
    }
    data[65536] = 2;
    fs::write(dir.join("different.bin"), &data).unwrap();
    let rules = Exclusions::compile(vec![Rule::Extension("txt".into())]).unwrap();
    let report = scan(dir.clone(), &rules, 1, 1_000_000).unwrap();
    assert_eq!(report.groups.len(), 1);
    assert_eq!(report.groups[0].paths.len(), 2);
    assert!(report.groups[0].paths.iter().all(|p| p == "a.bin" || p.ends_with("b.bin")));
    assert!(!report.partial);
    assert!(scan(dir.clone(), &rules, 1, 10).unwrap().partial);
    assert!(scan(dir.clone(), &rules, 100_000, 1_000_000).unwrap().groups.is_empty());
    assert_eq!(fs::read(dir.join("different.bin")).unwrap(), data);
    fs::remove_dir_all(dir).unwrap();
}
