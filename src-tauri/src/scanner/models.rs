use serde::{Deserialize, Serialize};
use crate::detection::models::DetectionStats;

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
    Low,
    Balanced,
    High,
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
    pub files: u64,
    pub directories: u64,
    pub skipped: u64,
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