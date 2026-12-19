pub mod hasher;
pub mod models;

mod signatures;

use std::path::Path;

use models::{Detection, DetectionCategory, DetectionStats};

const MAX_DETECTION_DETAILS: usize = 1000;

pub fn inspect_hash(
    path: &Path,
    hash: String,
    size: u64,
    stats: &mut DetectionStats,
) {
    stats.hashed += 1;
    stats.bytes_hashed = stats.bytes_hashed.saturating_add(size);

    let Some(signature) = signatures::lookup(&hash) else {
        return;
    };

    match signature.category {
        DetectionCategory::Malware => stats.malware_count += 1,
        DetectionCategory::Test => stats.test_count += 1,
    }

    if stats.detections.len() < MAX_DETECTION_DETAILS {
        stats.detections.push(Detection {
            name: signature.name.to_string(),
            category: signature.category,
            path: path.to_string_lossy().into_owned(),
            hash,
            size,
            source: signature.source.to_string(),
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    use sha2::{Digest, Sha256};

    #[test]
    fn recognises_eicar_signature() {
        let hash = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f";

        let signature = signatures::lookup(hash).unwrap();

        assert_eq!(signature.category, DetectionCategory::Test);
    }

    #[test]
    fn recognises_known_malware_signature() {
        let hash = "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa";

        let signature = signatures::lookup(hash).unwrap();

        assert_eq!(signature.category, DetectionCategory::Malware);
    }

    #[test]
    fn ignores_unknown_hashes() {
        let hash = hex::encode(Sha256::digest(b"Soap harmless test file"));

        assert!(signatures::lookup(&hash).is_none());
    }

    #[test]
    fn verifies_sha256_output() {
        let hash = hex::encode(Sha256::digest(b"abc"));

        assert_eq!(
            hash,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn separates_test_files_from_malware() {
        let mut stats = DetectionStats::default();

        inspect_hash(
            Path::new("test.txt"),
            "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f".into(),
            68,
            &mut stats,
        );

        assert_eq!(stats.test_count, 1);
        assert_eq!(stats.malware_count, 0);
        assert_eq!(stats.hashed, 1);
    }
}