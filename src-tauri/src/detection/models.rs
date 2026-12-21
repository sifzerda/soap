use serde::Serialize;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DetectionCategory {
    Malware,
    Test,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Detection {
    pub name: String,
    pub category: DetectionCategory,
    pub path: String,
    pub hash: String,
    pub size: u64,
    pub source: String,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectionStats {
    pub cache: super::cache::Stats,
    pub archives: super::archives::Stats,
    pub hashed: u64,
    pub bytes_hashed: u64,
    pub oversized: u64,
    pub hash_errors: u64,
    pub malware_count: u64,
    pub test_count: u64,
    pub detections: Vec<Detection>,
    pub clamav: ClamStats,
    pub yara: super::yara::Stats,
}
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClamStats {
    pub enabled: bool,
    pub available: bool,
    pub scanned: u64,
    pub matches: u64,
    pub errors: u64,
    pub excluded: u64,
    pub limited: u64,
    pub last_error: Option<String>,
}
