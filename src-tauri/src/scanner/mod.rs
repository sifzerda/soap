mod engine;
mod models;
mod targets;

use std::sync::{
    Arc,
    atomic::{AtomicU8, Ordering},
};

use tauri::{State, ipc::Channel};

use models::{ScanProgress, ScanType};

#[derive(Default)]
pub struct ScannerState {
    status: Arc<AtomicU8>,
}

struct ScanGuard(Arc<AtomicU8>);

impl Drop for ScanGuard {
    fn drop(&mut self) {
        self.0.store(0, Ordering::Release);
    }
}

#[tauri::command]
pub async fn start_scan(
    scan_type: ScanType,
    custom_path: Option<String>,
    on_progress: Channel<ScanProgress>,
    state: State<'_, ScannerState>,
) -> Result<ScanProgress, String> {
    let status = Arc::clone(&state.status);

    status.compare_exchange(
        0,
        1,
        Ordering::AcqRel,
        Ordering::Acquire,
    ).map_err(|_| "A scan is already running.".to_string())?;

    let guard = ScanGuard(status);

    tauri::async_runtime::spawn_blocking(move || {
        let targets = targets::get_targets(scan_type, custom_path)?;

        engine::scan(targets, &guard.0, on_progress)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn cancel_scan(state: State<'_, ScannerState>) -> bool {
    state.status.compare_exchange(
        1,
        2,
        Ordering::AcqRel,
        Ordering::Acquire,
    ).is_ok()
}