use super::*;

#[test]
fn custom_root_requires_an_absolute_directory_without_parent_steps() {
    for input in ["", ".", "relative", "relative/child"] {
        assert!(get_targets(ScanType::Custom, Some(input.into())).is_err());
    }
    let cwd = std::env::current_dir().unwrap();
    for path in [cwd.join(".."), cwd.join("Cargo.toml")] {
        assert!(get_targets(ScanType::Custom, Some(path.to_string_lossy().into_owned())).is_err());
    }
}
