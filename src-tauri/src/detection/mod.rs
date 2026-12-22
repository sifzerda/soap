pub mod archives;
pub mod cache;
pub mod hasher;
pub mod models;
pub mod yara;

mod signatures;

use std::path::Path;

use models::{Detection, DetectionCategory, DetectionStats};

const MAX_DETECTION_DETAILS: usize = 1000;

use crate::clamav::stream::ClamVerdict;
use hasher::ClamOutcome;

/// Account for every engine, but record at most one finding per file.
pub fn inspect_file(
    path: &Path,
    hash: [u8; 32],
    size: u64,
    outcome: ClamOutcome,
    rules: yara::Verdict,
    stats: &mut DetectionStats,
) {
    stats.hashed += 1;
    stats.bytes_hashed = stats.bytes_hashed.saturating_add(size);
    let clam = match outcome {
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
        ClamOutcome::Verdict(ClamVerdict::LimitExceeded(message) | ClamVerdict::Encrypted(message)) => {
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

    let names = stats.yara.record(rules);
    let signature = signatures::lookup(&hash);
    // Preserve the existing precedence: local signature, then ClamAV, then YARA-X.
    let category = if let Some(sig) = signature {
        sig.category
    } else if let Some(label) = &clam {
        if label.as_bytes().windows(5).any(|part| part.eq_ignore_ascii_case(b"eicar")) {
            DetectionCategory::Test
        } else {
            DetectionCategory::Malware
        }
    } else if names.is_empty() {
        return;
    } else if stats.yara.demo {
        DetectionCategory::Test
    } else {
        DetectionCategory::Malware
    };
    match category {
        DetectionCategory::Malware => stats.malware_count += 1,
        DetectionCategory::Test => stats.test_count += 1,
    }
    if stats.detections.len() >= MAX_DETECTION_DETAILS {
        return;
    }

    let mut name = String::new();
    let mut source = String::new();
    let mut append = |engine: &str, label: &str| {
        if !source.is_empty() {
            source.push_str(" + ");
            name.push_str(" / ");
        }
        source.push_str(engine);
        name.push_str(label);
    };
    if let Some(sig) = signature {
        append(sig.source, sig.name);
    }
    if let Some(label) = clam {
        append("ClamAV", &label);
    }
    if let Some((first, rest)) = names.split_first() {
        append("YARA-X", first);
        for rule in rest {
            name.push_str(", ");
            name.push_str(rule);
        }
    }
    stats.detections.push(Detection {
        category,
        name,
        source,
        path: path.to_string_lossy().into_owned(),
        hash: hex::encode(hash),
        size,
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    use sha2::{Digest, Sha256};

    #[test]
    fn recognises_eicar_signature() {
        let hash = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f";

        let signature = signatures::lookup(&hex::FromHex::from_hex(hash).unwrap()).unwrap();

        assert_eq!(signature.category, DetectionCategory::Test);
    }

    #[test]
    fn recognises_known_malware_signature() {
        let hash = "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa";

        let signature = signatures::lookup(&hex::FromHex::from_hex(hash).unwrap()).unwrap();

        assert_eq!(signature.category, DetectionCategory::Malware);
    }

    #[test]
    fn ignores_unknown_hashes() {
        let hash = Sha256::digest(b"Soap harmless test file").into();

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
}
#[cfg(test)]
mod combined_tests {
    use super::*;
    #[test]
    fn shared_match_counts_once() {
        let mut stats = DetectionStats::default();
        inspect_file(
            Path::new("fixture"),
            signatures::SIGNATURES[0].hash,
            68,
            ClamOutcome::Verdict(ClamVerdict::Found("Eicar-Test".into())),
            yara::Verdict::Disabled,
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
            signatures::SIGNATURES[1].hash,
            1,
            ClamOutcome::Error("offline".into()),
            yara::Verdict::Disabled,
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
