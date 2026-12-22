use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    sync::{Arc, Mutex},
    time::Duration,
};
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

struct Compiled {
    text: Box<str>,
    rules: Arc<Rules>,
    stats: Stats,
}

// Validation and scans share only immutable rules. Each worker owns its scanner.
static CACHE: Mutex<Option<Compiled>> = Mutex::new(None);

pub fn compile(source: &str) -> Result<(Arc<Rules>, Stats), String> {
    let mut cache = CACHE.lock().unwrap_or_else(|e| e.into_inner());
    compile_cached(source, &mut cache)
}

fn compile_cached(
    source: &str,
    cache: &mut Option<Compiled>,
) -> Result<(Arc<Rules>, Stats), String> {
    if source.len() > 65536 {
        return Err("Use at most 64 KiB of local rules.".into());
    }
    let demo = source.trim().is_empty();
    let text = if demo { DEMO } else { source };
    if let Some(hit) = cache.as_ref().filter(|item| item.text.as_ref() == text) {
        return Ok((
            Arc::clone(&hit.rules),
            Stats {
                demo,
                ..hit.stats.clone()
            },
        ));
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
    let rules = Arc::new(rules);
    *cache = Some(Compiled {
        text: text.into(),
        rules: Arc::clone(&rules),
        stats: info.clone(),
    });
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
    rules: Option<&'a Rules>,
    scanner: Option<Scanner<'a>>,
    data: Vec<u8>,
    eligible: bool,
    small_run: u8,
}
impl<'a> Worker<'a> {
    pub fn new(rules: Option<&'a Rules>) -> Self {
        Self {
            rules,
            scanner: None,
            data: Vec::new(),
            eligible: false,
            small_run: 0,
        }
    }
    pub fn skip(&mut self) {
        self.begin(0);
        self.eligible = false;
    }
    pub fn begin(&mut self, size: u64) {
        self.data.clear();
        // Retain large allocations through short bursts, but release them after
        // 32 consecutive inputs using at most a quarter of the buffer.
        let capacity = self.data.capacity();
        let underused = size > LIMIT as u64 || size <= (capacity / 4) as u64;
        if capacity > 1024 * 1024 && underused {
            self.small_run += 1;
            if self.small_run == 32 {
                self.data = Vec::new();
                self.small_run = 0;
            }
        } else {
            self.small_run = 0;
        }
        self.eligible = self.rules.is_some() && size <= LIMIT as u64;
        if self.eligible && size as usize > self.data.capacity() {
            // Amortise growth for folders containing progressively larger files.
            self.data
                .reserve_exact((size as usize).next_power_of_two().min(LIMIT));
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
        let Some(rules) = self.rules else {
            return Verdict::Disabled;
        };
        if !self.eligible {
            return Verdict::Excluded;
        }
        let scanner = self.scanner.get_or_insert_with(|| {
            let mut scanner = Scanner::new(rules);
            scanner.set_timeout(Duration::from_secs(3));
            scanner
        });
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

impl Stats {
    pub(super) fn record(&mut self, verdict: Verdict) -> Vec<String> {
        match verdict {
            Verdict::Disabled => {}
            Verdict::Excluded => self.excluded += 1,
            Verdict::Failed(error) => {
                self.errors += 1;
                self.last_error = Some(error);
            }
            Verdict::Checked(names) => {
                self.scanned += 1;
                if !names.is_empty() {
                    self.matched_files += 1;
                }
                return names;
            }
        }
        Vec::new()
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
}

#[cfg(test)]
#[path = "../../tests/suite/yara_cache.rs"]
mod cache_tests;
