use super::models::DetectionCategory;

pub struct Signature {
    pub hash: &'static str,
    pub name: &'static str,
    pub category: DetectionCategory,
    pub source: &'static str,
}

pub const SIGNATURES: &[Signature] = &[
    Signature {
        hash: "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f",
        name: "EICAR Antivirus Test File",
        category: DetectionCategory::Test,
        source: "Soap SHA-256",
    },
    Signature {
        hash: "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa",
        name: "Ransomware.Win32.WannaCry",
        category: DetectionCategory::Malware,
        source: "Soap SHA-256",
    },
];

pub fn lookup(hash: &str) -> Option<&'static Signature> {
    SIGNATURES.iter().find(|signature| signature.hash == hash)
}