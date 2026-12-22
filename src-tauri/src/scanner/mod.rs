use crate::error::{AppError, AppResult, blocking, maintenance};
#[cfg(feature = "combined")]
pub mod cleanup;
mod engine;
mod resources;
mod exclusions;
pub mod adware;
mod startup_sources;
pub mod launches;
pub mod network;
pub mod models;
mod targets;

use std::sync::{
    Arc,
    atomic::{AtomicU8, Ordering},
};

use tauri::{AppHandle, State, ipc::Channel};

use models::{ScanOptions, ScanOrigin, ScanProgress, ScanResult, ScanType};

use crate::database::history::{save_scan, scan_roots, timestamp};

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
    options: ScanOptions,
    on_progress: Channel<ScanProgress>,
    state: State<'_, ScannerState>,
) -> AppResult<ScanResult> {
    let status = Arc::clone(&state.status);

    status
        .compare_exchange(IDLE, SCANNING, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| AppError::Busy("A scan is already running."))?;

    let guard = ScanGuard(status);

    blocking(move || {
        let _lock = maintenance("Engine startup or definition update in progress. Please wait.")?;
        let _activity = crate::clamav::lifecycle::Activity;
        let started = timestamp();

        let ScanOptions { scan_type, origin, custom_path, performance, max_file_size_mb, enable_clamav, auto_start, yara_source, exclusions, incremental } = options;
        let exclusions = exclusions::Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        let kind = match &scan_type {
            ScanType::Quick => "quick",
            ScanType::Full => "full",
            ScanType::Custom => "custom",
        };

        let targets = if origin == ScanOrigin::Explorer {
            if !matches!(scan_type, ScanType::Custom) {
                return Err(AppError::Invalid("Invalid Explorer request."));
            }
            vec![
                crate::explorer::request::target(
                    custom_path.ok_or(AppError::Invalid("Missing Explorer selection."))?,
                )
                .map_err(AppError::Scanner)?,
            ]
        } else {
            targets::get_targets(scan_type, custom_path).map_err(AppError::Scanner)?
        };

        tracing::info!(name: "scan_started", target: "soap", clamav=enable_clamav, yara=yara_source.is_some());
        let startup_error = if enable_clamav && auto_start {
            crate::clamav::lifecycle::ensure(|| guard.0.load(Ordering::Acquire) == CANCELLED).err()
        } else {
            None
        };
        let (cache, cache_status) = if incremental && origin != ScanOrigin::Explorer {
            match crate::detection::cache::Cache::open(&app, enable_clamav, yara_source.as_deref(), max_file_size_mb) {
                Ok(cache) => (Some(cache), "Incremental"),
                Err(reason) => (None, reason),
            }
        } else { (None, "Fresh checks") };
        let roots = scan_roots(&targets);
        let mut progress = engine::scan(
            targets,
            &guard.0,
            on_progress,
            performance,
            max_file_size_mb,
            enable_clamav,
            yara_source,
            &exclusions,
            cache.as_ref(),
        )
        .map_err(AppError::Scanner)?;

        progress.detection.cache.status = cache_status.to_owned();
        if let Some(cache) = cache && !progress.cancelled && progress.errors == 0 {
            match cache.save() {
                Ok(n) => progress.detection.cache.stored = n,
                Err(_) => progress.detection.cache.status = "Cache write failed".into(),
            }
        }
        if !progress.detection.clamav.available && startup_error.is_some() {
            progress.detection.clamav.last_error = startup_error;
        }
        let finished = timestamp();

        let label = match origin {
            ScanOrigin::Explorer => "Explorer".to_owned(),
            ScanOrigin::Scheduled => format!("scheduled {kind}"),
            ScanOrigin::Manual => kind.to_owned(),
        };
        let history_error = save_scan(&app, &label, started, finished, &roots, &progress)
            .err()
            .map(|error| error.to_string());

        let av = &progress.detection.clamav;
        tracing::info!(name: "scan_finished", target: "soap",
            files=progress.files, bytes=progress.total_bytes, elapsed_ms=progress.elapsed_ms,
            cancelled=progress.cancelled, errors=progress.errors, hashed=progress.detection.hashed,
            hash_errors=progress.detection.hash_errors, clamav_scanned=av.scanned,
            clamav_errors=av.errors, history_saved=history_error.is_none());
        if av.enabled && (!av.available || av.last_error.is_some()) {
            tracing::warn!(name: "engine_degraded", target: "soap", available=av.available);
        }
        Ok(ScanResult {
            progress,
            history_error,
        })
    })
    .await.inspect_err(|_| tracing::warn!(name: "scan_failed", target: "soap", ""))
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
