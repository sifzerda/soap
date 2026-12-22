use super::*;

#[test]
fn naming_variants_are_treated_as_possible_installs() {
    let names = vec!["Microsoft Visual Studio Code (User)".into(), "GitHubDesktop".into(), "Discord Canary".into()];
    assert!(registered("Visual Studio Code",&names));
    assert!(registered("GitHub Desktop",&names));
    assert!(registered("Discord",&names));
    assert!(!registered("Figma",&names));
}

#[test]
fn settings_are_read_only_and_exclusions_apply() {
    let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(root.join("User")).unwrap();
    for name in ["User/settings.json","Preferences","Cookies","Login Data","notes.txt"] {
        fs::write(root.join(name),b"keep").unwrap();
        assert!(!Category::Chromium.accepts(&root.join(name)));
    }
    let rows = settings(&root,&Exclusions::default());
    assert_eq!(rows.len(),2);
    let rules = Exclusions::compile(vec![Rule::Extension("json".into())]).unwrap();
    let remaining = settings(&root,&rules);
    assert_eq!(remaining.len(),1);
    assert_eq!(remaining[0].name,"Preferences");
    assert_eq!(fs::read(root.join("User/settings.json")).unwrap(),b"keep");
    fs::remove_dir_all(root).unwrap();
}
