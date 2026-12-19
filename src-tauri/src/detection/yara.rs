use super::models::{Detection, DetectionCategory, DetectionStats};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{path::Path, time::Duration};
use yara_x::{Compiler, Rules, Scanner};

pub const LIMIT: usize = 8 * 1024 * 1024;
const DEMO: &str = r#"rule Soap_Demo {
    strings:
        $marker = "SOAP-YARAX-SAFE-TEST-2026"
    condition:
        filesize == 25 and $marker at 0
}"#;

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub enabled: bool,
    pub demo: bool,
    pub rules: usize,
    pub fingerprint: String,
    pub scanned: u64,
    pub matched_files: u64,
    pub excluded: u64,
    pub errors: u64,
    pub last_error: Option<String>,
}

pub fn compile(source: &str) -> Result<(Rules, Stats), String> {
    let demo = source.trim().is_empty();
    let text = if demo { DEMO } else { source };
    if text.len() > 65536 {
        return Err("Use at most 64 KiB of local rules.".into());
    }
    let mut compiler = Compiler::new();
    compiler.enable_includes(false);
    compiler.add_source(text).map_err(|e| e.to_string())?;
    let rules = compiler.build();
    let count = rules.iter().count();
    if !(1..=64).contains(&count) {
        return Err("Provide between 1 and 64 rules.".into());
    }
    let info = Stats {
        enabled: true,
        demo,
        rules: count,
        fingerprint: hex::encode(Sha256::digest(text.as_bytes())),
        ..Default::default()
    };
    Ok((rules, info))
}

pub enum Verdict {
    Disabled,
    Excluded,
    Checked(Vec<String>),
    Failed(String),
}

// Only retain a complete, bounded copy of bytes already read for hashing.
pub struct Worker<'a> {
    scanner: Option<Scanner<'a>>,
    data: Vec<u8>,
    eligible: bool,
}
impl<'a> Worker<'a> {
    pub fn new(rules: Option<&'a Rules>) -> Self {
        let scanner = rules.map(|r| {
            let mut s = Scanner::new(r);
            s.set_timeout(Duration::from_secs(3));
            s
        });
        Self {
            scanner,
            data: Vec::new(),
            eligible: false,
        }
    }
    pub fn begin(&mut self, size: u64) {
        self.data.clear();
        self.eligible = self.scanner.is_some() && size <= LIMIT as u64;
        if self.eligible {
            self.data.reserve_exact(size as usize);
        }
    }
    pub fn push(&mut self, chunk: &[u8]) {
        if self.eligible {
            if self.data.len() + chunk.len() > LIMIT {
                self.eligible = false;
            } else {
                self.data.extend_from_slice(chunk);
            }
        }
    }
    pub fn finish(&mut self) -> Verdict {
        let Some(scanner) = self.scanner.as_mut() else {
            return Verdict::Disabled;
        };
        if !self.eligible {
            return Verdict::Excluded;
        }
        match scanner.scan(&self.data) {
            Ok(results) => Verdict::Checked(
                results
                    .matching_rules()
                    .map(|r| r.identifier().to_string())
                    .collect(),
            ),
            Err(e) => Verdict::Failed(e.to_string()),
        }
    }
}

pub fn merge(
    path: &Path,
    hash: String,
    bytes: u64,
    verdict: Verdict,
    prior: (usize, u64, u64),
    stats: &mut DetectionStats,
) {
    let names = match verdict {
        Verdict::Disabled => return,
        Verdict::Excluded => {
            stats.yara.excluded += 1;
            return;
        }
        Verdict::Failed(e) => {
            stats.yara.errors += 1;
            stats.yara.last_error = Some(e);
            return;
        }
        Verdict::Checked(names) => {
            stats.yara.scanned += 1;
            names
        }
    };
    if names.is_empty() {
        return;
    }
    stats.yara.matched_files += 1;
    let (index, non_test, tests) = prior;
    let name = names.join(", ");
    if stats.malware_count != non_test || stats.test_count != tests {
        if let Some(existing) = stats.detections.get_mut(index) {
            existing.source.push_str(" + YARA-X");
            existing.name.push_str(" / ");
            existing.name.push_str(&name);
        }
        return;
    }
    let category = if stats.yara.demo {
        stats.test_count += 1;
        DetectionCategory::Test
    } else {
        stats.malware_count += 1;
        DetectionCategory::Malware
    };
    if index < super::MAX_DETECTION_DETAILS {
        stats.detections.push(Detection {
            name,
            category,
            hash,
            path: path.to_string_lossy().into_owned(),
            size: bytes,
            source: "YARA-X".into(),
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn demo_and_bounds() {
        let (rules, stats) = compile("").unwrap();
        assert!(stats.demo);
        let mut worker = Worker::new(Some(&rules));
        let marker = b"SOAP-YARAX-SAFE-TEST-2026";
        worker.begin(marker.len() as u64);
        worker.push(&marker[..10]);
        worker.push(&marker[10..]);
        assert!(matches!(worker.finish(),Verdict::Checked(n) if n==["Soap_Demo"]));
        worker.begin(3);
        worker.push(b"abc");
        assert!(matches!(worker.finish(),Verdict::Checked(n) if n.is_empty()));
        worker.begin(LIMIT as u64 + 1);
        assert!(matches!(worker.finish(), Verdict::Excluded));
    }
    #[test]
    fn blocks_includes_and_invalid_rules() {
        assert!(compile("not a rule").is_err());
        assert!(compile("include \"other.yar\"").is_err());
        assert!(compile(&"a".repeat(65537)).is_err());
    }
    #[test]
    fn merges_without_counting_twice() {
        let mut stats = DetectionStats::default();
        let hash = super::super::signatures::SIGNATURES[0].hash.to_string();
        super::super::inspect_hash(Path::new("fixture"), hash.clone(), 68, &mut stats);
        merge(
            Path::new("fixture"),
            hash,
            68,
            Verdict::Checked(vec!["Sample".into()]),
            (0, 0, 0),
            &mut stats,
        );
        assert_eq!(
            (
                stats.detections.len(),
                stats.test_count,
                stats.malware_count,
                stats.yara.matched_files
            ),
            (1, 1, 0, 1)
        );
        assert!(stats.detections[0].source.ends_with("YARA-X"));
    }
}
