use crate::detection::models::DetectionStats;
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScanType {
    Quick,
    Full,
    Custom,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PerformanceMode {
    Adaptive,
    Low,
    Balanced,
    High,
}

#[derive(Debug, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ScanOrigin {
    Manual,
    Scheduled,
    Explorer,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScanOptions {
    #[serde(default)]
    pub incremental: bool,
    #[serde(default)]
    pub exclusions: Vec<super::exclusions::Rule>,
    pub scan_type: ScanType,
    pub origin: ScanOrigin,
    pub custom_path: Option<String>,
    pub performance: PerformanceMode,
    pub max_file_size_mb: u64,
    pub enable_clamav: bool,
    pub auto_start: bool,
    pub yara_source: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanError {
    pub path: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub resources: super::resources::Resources,
    pub files: u64,
    pub directories: u64,
    pub skipped: u64,
    pub excluded_files: u64,
    pub excluded_folders: u64,
    pub errors: u64,
    pub total_bytes: u64,
    pub files_per_second: f64,
    pub current_file: String,
    pub elapsed_ms: u64,
    pub cancelled: bool,
    pub error_details: Vec<ScanError>,
    pub detection: DetectionStats,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub progress: ScanProgress,
    pub history_error: Option<String>,
}
#[cfg(test)]
#[path = "../../tests/suite/scan_options.rs"]
mod options_tests;
