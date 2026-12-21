use super::*;

#[test]
fn only_known_cache_names_are_eligible() {
    assert!(cache_name("0123456789ABCDEF_0", false));
    assert!(cache_name(&"a".repeat(40), true));
    for name in ["Cookies", "Login Data", "History", "places.sqlite", "Web Data", "index",
        "0123456789ABCDEF_2", "0123456789ABCDEF_0.exe", "../0123456789ABCDEF_0"] {
        assert!(!cache_name(name, true));
        assert!(!cache_name(name, false));
    }
}

#[test]
fn profiles_and_roots_are_restricted() {
    assert!(profile_allowed("Profile 3", false));
    assert!(!profile_allowed("Profile 3/sub", false));
    assert!(!profile_allowed("..", true));
    assert!(Category::Firefox.root().is_err());
    assert!(Category::Chromium.root().is_err());
    assert!(target("not-a-profile").is_err());
}

#[test]
fn apps_only_offer_recognised_cache_locations() {
    let base = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    for dir in ["Code/Cache/Cache_Data", "Code/Code Cache/js", "Code/User",
        "Code/Local Storage", "Unknown/Cache/Cache_Data"] {
        fs::create_dir_all(base.join(dir)).unwrap();
    }
    let names = HashSet::from(["code.exe".to_owned()]);
    let rows = application_targets(&base, &Exclusions::default(), Some(&names));
    assert_eq!(rows.len(), 2);
    assert!(rows.iter().all(|row| row.browser == "Visual Studio Code" && row.running == Some(true)));
    assert_ne!(rows[0].id, rows[1].id);
    let rules = Exclusions::compile(vec![Rule::Folder(base.join("Code/Cache").display().to_string())]).unwrap();
    let remaining = application_targets(&base, &rules, None);
    assert_eq!(remaining.len(), 1);
    assert_eq!(remaining[0].kind, "Script cache");
    assert_eq!(remaining[0].running, None);
    assert!(!remaining[0].category.accepts(Path::new("settings.json")));
    fs::remove_dir_all(base).unwrap();
}
