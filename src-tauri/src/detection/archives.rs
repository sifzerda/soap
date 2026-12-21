use super::hasher::ClamOutcome;
use crate::clamav::stream::ClamVerdict;
use serde::Serialize;
use std::path::Path;

#[derive(Clone, Copy, Debug, Serialize)]
pub enum Format {
    Zip,
    Rar,
    SevenZip,
    Other,
}

pub fn header(data: &[u8]) -> Option<Format> {
    if data.starts_with(b"PK\x03\x04") || data.starts_with(b"PK\x05\x06") || data.starts_with(b"PK\x07\x08") {
        Some(Format::Zip)
    } else if data.starts_with(b"Rar!\x1a\x07\x00") || data.starts_with(b"Rar!\x1a\x07\x01\x00") {
        Some(Format::Rar)
    } else if data.starts_with(b"7z\xbc\xaf\x27\x1c") {
        Some(Format::SevenZip)
    } else {
        None
    }
}

pub(super) fn named(path: &Path) -> Option<Format> {
    match path.extension()?.to_str()? {
        ext if ext.eq_ignore_ascii_case("zip") => Some(Format::Zip),
        ext if ext.eq_ignore_ascii_case("rar") => Some(Format::Rar),
        ext if ext.eq_ignore_ascii_case("7z") => Some(Format::SevenZip),
        _ => None,
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Detail {
    path: String,
    format: Format,
    by_header: bool,
    status: &'static str,
    evidence: String,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    total: u64,
    matches: u64,
    no_match: u64,
    encrypted: u64,
    limited: u64,
    unchecked: u64,
    details: Vec<Detail>,
}

impl Stats {
    pub fn snapshot(&self) -> Self {
        Self { total: self.total, matches: self.matches, no_match: self.no_match,
            encrypted: self.encrypted, limited: self.limited, unchecked: self.unchecked,
            details: Vec::new() }
    }

    fn push(&mut self, path: &Path, format: Format, by_header: bool, status: &'static str, evidence: &str) {
        self.total += 1;
        // Reserve bounded report space for higher priority outcomes.
        if self.details.len() == 200 && status != "No match" {
            let slot = self.details.iter().position(|d| d.status == "No match")
                .or_else(|| (status == "Match" || status == "Encrypted" || status == "Limit reached")
                    .then(|| self.details.iter().position(|d| d.status == "Unchecked")).flatten());
            if let Some(i) = slot {
                self.details.swap_remove(i);
            }
        }
        if self.details.len() < 200 {
            self.details.push(Detail {
                path: path.to_string_lossy().into_owned(), format, by_header, status,
                evidence: evidence.chars().take(300).collect(),
            });
        }
    }

    pub fn skipped(&mut self, path: &Path, reason: &str) {
        if let Some(format) = named(path) {
            self.unchecked += 1;
            self.push(path, format, false, "Unchecked", reason);
        }
    }

    pub fn observe(&mut self, path: &Path, magic: Option<Format>, outcome: &ClamOutcome) {
        let encrypted = matches!(outcome, ClamOutcome::Verdict(ClamVerdict::Encrypted(_)));
        let Some(format) = magic.or_else(|| named(path)).or_else(|| encrypted.then_some(Format::Other)) else {
            return;
        };
        let (status, evidence): (&str, &str) = match outcome {
            ClamOutcome::Verdict(ClamVerdict::NoMatch) => {
                self.no_match += 1;
                ("No match", "ClamAV returned OK for the container.")
            }
            ClamOutcome::Verdict(ClamVerdict::Found(name)) => {
                self.matches += 1;
                ("Match", name.as_str())
            }
            ClamOutcome::Verdict(ClamVerdict::Encrypted(name)) => {
                self.encrypted += 1;
                ("Encrypted", name.as_str())
            }
            ClamOutcome::Verdict(ClamVerdict::LimitExceeded(name)) => {
                self.limited += 1;
                ("Limit reached", name.as_str())
            }
            other => {
                self.unchecked += 1;
                let reason = match other {
                    ClamOutcome::Excluded => "Above the ClamAV stream limit.",
                    ClamOutcome::Error(_) => "ClamAV stream failed.",
                    _ => "ClamAV disabled or unavailable.",
                };
                ("Unchecked", reason)
            }
        };
        self.push(path, format, magic.is_some(), status, evidence);
    }
}

#[cfg(test)]
#[path = "../../tests/suite/archives.rs"]
mod tests;
