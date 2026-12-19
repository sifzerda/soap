mod engine;
pub mod models;
mod targets;

use std::sync::{
    Arc,
    atomic::{AtomicU8, Ordering},
};

use tauri::{AppHandle, State, ipc::Channel};

use models::{PerformanceMode, ScanProgress, ScanResult, ScanType};

use crate::database::history::{save_scan, timestamp};

/* -------------------- SCANNER STATES -------------------- */

const IDLE: u8 = 0;
const SCANNING: u8 = 1;
const CANCELLED: u8 = 2;
const PAUSED: u8 = 3;

#[derive(Default)]
pub struct ScannerState {
    status: Arc<AtomicU8>,
}

struct ScanGuard(Arc<AtomicU8>);

impl Drop for ScanGuard {
    fn drop(&mut self) {
        self.0.store(IDLE, Ordering::Release);
    }
}

/* -------------------- START SCAN -------------------- */

#[tauri::command]
pub async fn start_scan(
    app: AppHandle,
    scan_type: ScanType,
    custom_path: Option<String>,
    performance: PerformanceMode,
    max_file_size_mb: u64,
    enable_clamav: bool,
    on_progress: Channel<ScanProgress>,
    state: State<'_, ScannerState>,
) -> Result<ScanResult, String> {
    let status = Arc::clone(&state.status);

    status
        .compare_exchange(IDLE, SCANNING, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "A scan is already running.".to_string())?;

    let guard = ScanGuard(status);

    tauri::async_runtime::spawn_blocking(move || {
        let _lock = crate::MAINTENANCE.try_lock().map_err(|_| "Definition update in progress. Please wait.".to_string())?;
        let started = timestamp();

        let kind = match &scan_type {
            ScanType::Quick => "quick",
            ScanType::Full => "full",
            ScanType::Custom => "custom",
        };

        let targets = targets::get_targets(scan_type, custom_path)?;

        let progress = engine::scan(targets.clone(), &guard.0, on_progress, performance, max_file_size_mb, enable_clamav,)?;

        let finished = timestamp();

        let history_error = save_scan(&app, kind, started, finished, &targets, &progress).err();

        Ok::<ScanResult, String>(ScanResult {
            progress,
            history_error,
        })
    })
    .await
    .map_err(|error| error.to_string())?
}

/* -------------------- PAUSE SCAN -------------------- */

#[tauri::command]
pub fn pause_scan(state: State<'_, ScannerState>) -> bool {
    state
        .status
        .compare_exchange(SCANNING, PAUSED, Ordering::AcqRel, Ordering::Acquire)
        .is_ok()
}

/* -------------------- RESUME SCAN -------------------- */

#[tauri::command]
pub fn resume_scan(state: State<'_, ScannerState>) -> bool {
    state
        .status
        .compare_exchange(PAUSED, SCANNING, Ordering::AcqRel, Ordering::Acquire)
        .is_ok()
}

/* -------------------- CANCEL SCAN -------------------- */

#[tauri::command]
pub fn cancel_scan(state: State<'_, ScannerState>) -> bool {
    state
        .status
        .fetch_update(
            Ordering::AcqRel,
            Ordering::Acquire,
            |current| match current {
                SCANNING | PAUSED => Some(CANCELLED),
                _ => None,
            },
        )
        .is_ok()
}
