use super::models::DetectionCategory;

pub struct Signature {
    pub hash: [u8; 32],
    pub name: &'static str,
    pub category: DetectionCategory,
    pub source: &'static str,
}

// Decode the built-in database once. Normal scans compare binary digests.
pub static SIGNATURES: std::sync::LazyLock<[Signature; 2]> = std::sync::LazyLock::new(|| {
    [
        Signature {
            hash: <[u8; 32] as hex::FromHex>::from_hex(
                "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f",
            )
            .expect("valid built-in SHA-256"),
            name: "EICAR Antivirus Test File",
            category: DetectionCategory::Test,
            source: "Soap SHA-256",
        },
        Signature {
            hash: <[u8; 32] as hex::FromHex>::from_hex(
                "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa",
            )
            .expect("valid built-in SHA-256"),
            name: "Ransomware.Win32.WannaCry",
            category: DetectionCategory::Malware,
            source: "Soap SHA-256",
        },
    ]
});

pub fn lookup(hash: &[u8; 32]) -> Option<&'static Signature> {
    SIGNATURES.iter().find(|signature| &signature.hash == hash)
}
