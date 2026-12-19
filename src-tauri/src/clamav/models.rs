use serde::Serialize;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClamAVStatus {
    pub installed: bool,
    pub managed_pid: Option<u32>,
    pub starting: bool,
    pub running: bool,
    pub version: Option<String>,
    pub database_version: Option<String>,
    pub database_date: Option<String>,
    pub error: Option<String>,
}