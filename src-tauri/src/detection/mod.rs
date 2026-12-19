pub mod hasher;
pub mod models;
pub mod yara;

mod signatures;

use std::path::Path;

use models::{Detection, DetectionCategory, DetectionStats};

const MAX_DETECTION_DETAILS: usize = 1000;

pub fn inspect_hash(path: &Path, hash: String, size: u64, stats: &mut DetectionStats) {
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
use crate::clamav::stream::ClamVerdict;
use hasher::ClamOutcome;

pub fn inspect_file(
    path: &Path,
    hash: String,
    size: u64,
    outcome: ClamOutcome,
    stats: &mut DetectionStats,
) {
    let name = match outcome {
        ClamOutcome::Disabled => None,
        ClamOutcome::Excluded => {
            stats.clamav.excluded += 1;
            None
        }
        ClamOutcome::Error(message) => {
            stats.clamav.errors += 1;
            stats.clamav.last_error = Some(message);
            None
        }
        ClamOutcome::Verdict(ClamVerdict::LimitExceeded(message)) => {
            stats.clamav.limited += 1;
            stats.clamav.last_error = Some(message);
            None
        }
        ClamOutcome::Verdict(ClamVerdict::NoMatch) => {
            stats.clamav.scanned += 1;
            None
        }
        ClamOutcome::Verdict(ClamVerdict::Found(name)) => {
            stats.clamav.scanned += 1;
            stats.clamav.matches += 1;
            Some(name)
        }
    };

    let Some(name) = name else {
        return inspect_hash(path, hash, size, stats);
    };

    let before = stats.detections.len();
    let known = signatures::lookup(&hash).is_some();
    inspect_hash(path, hash.clone(), size, stats);
    if known {
        if let Some(item) = stats.detections.get_mut(before) {
            item.source = "Soap SHA-256 + ClamAV".into();
            item.name = format!("{} / {name}", item.name);
        }
        return;
    }

    let category = if name.to_ascii_lowercase().contains("eicar") {
        stats.test_count += 1;
        DetectionCategory::Test
    } else {
        stats.malware_count += 1;
        DetectionCategory::Malware
    };
    if before < MAX_DETECTION_DETAILS {
        stats.detections.push(Detection {
            category,
            name,
            hash,
            size,
            source: "ClamAV".into(),
            path: path.to_string_lossy().into_owned(),
        });
    }
}

#[cfg(test)]
mod combined_tests {
    use super::*;
    #[test]
    fn shared_match_counts_once() {
        let mut stats = DetectionStats::default();
        inspect_file(
            Path::new("fixture"),
            signatures::SIGNATURES[0].hash.into(),
            68,
            ClamOutcome::Verdict(ClamVerdict::Found("Eicar-Test".into())),
            &mut stats,
        );
        assert_eq!(
            (
                stats.test_count,
                stats.malware_count,
                stats.clamav.matches,
                stats.detections.len()
            ),
            (1, 0, 1, 1)
        );
    }
    #[test]
    fn fallback_keeps_hash_match() {
        let mut stats = DetectionStats::default();
        inspect_file(
            Path::new("fixture"),
            signatures::SIGNATURES[1].hash.into(),
            1,
            ClamOutcome::Error("offline".into()),
            &mut stats,
        );
        assert_eq!(
            (
                stats.hashed,
                stats.malware_count,
                stats.clamav.errors,
                stats.clamav.scanned
            ),
            (1, 1, 1, 0)
        );
    }
}
