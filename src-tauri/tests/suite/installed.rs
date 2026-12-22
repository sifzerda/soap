use super::*;

#[test]
fn only_canonical_msi_codes_are_accepted() {
    let code = "{01234567-89AB-cdef-0123-456789abcdef}";
    assert!(product_code(code));
    assert!(!product_code(&format!("{code} /quiet")));
    assert!(!product_code(&code.replace('-', "/")));
    assert!(!product_code(&code.replace('0', "Z")));
    assert!(!product_code("C:\\setup.msi"));
    assert!(!product_code(&code[1..37]));
}

#[test]
fn shared_and_unknown_entries_are_left_to_windows() {
    for name in ["Windows SDK", "Soap Shield", "Shared Runtime", "Network Driver", "Security Update"] {
        assert!(settings_only(name, "Example Vendor"));
    }
    assert!(settings_only("Office", "Microsoft Corporation"));
    assert!(settings_only("Example", ""));
    assert!(!settings_only("Photo Studio", "Example Vendor"));
}
