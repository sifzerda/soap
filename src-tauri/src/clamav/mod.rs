pub(crate) mod client;
pub(crate) mod lifecycle;
mod models;
pub(crate) mod stream;
pub(crate) mod updates;

use std::path::Path;

use models::ClamAVStatus;

/* -------------------- ENGINE STATUS -------------------- */

#[tauri::command]
pub async fn get_clamav_status() -> Result<ClamAVStatus, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let installed = Path::new(r"C:\Program Files\ClamAV\clamd.exe").is_file();

        let (managed_pid, starting) = lifecycle::snapshot();
        let mut status = ClamAVStatus {
            managed_pid,
            starting,
            installed,
            running: false,
            version: None,
            database_version: None,
            database_date: None,
            error: None,
        };

        if let Err(error) = client::ping() {
            status.error = Some(error.to_string());

            return status;
        }

        match client::version() {
            Ok(response) => {
                status.running = true;
                let mut parts = response.splitn(3, '/');

                status.version = parts.next().map(|value| value.trim().to_string());

                status.database_version = parts.next().map(|value| value.trim().to_string());

                status.database_date = parts.next().map(|value| value.trim().to_string());
            }

            Err(error) => {
                status.error = Some(error.to_string());
            }
        }

        status
    })
    .await
    .map_err(|error| error.to_string())
}
#[tauri::command]
pub async fn definition_status() -> Result<updates::Definitions, String> {
    tauri::async_runtime::spawn_blocking(|| updates::inspect(&updates::root()?))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn update_definitions(
    on_progress: tauri::ipc::Channel<String>,
) -> Result<updates::Outcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = crate::MAINTENANCE
            .try_lock()
            .map_err(|_| "A scan or update is already running.".to_string())?;
        let _activity = lifecycle::Activity;
        updates::update(|step| {
            let _ = on_progress.send(step.to_owned());
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn set_engine_idle(minutes: u64) -> Result<(), String> {
    lifecycle::configure(minutes)
}

#[tauri::command]
pub async fn control_engine(start: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _lock = crate::MAINTENANCE.try_lock().map_err(|_| {
            "Wait for the current scan, update or engine action to finish.".to_string()
        })?;
        if start {
            lifecycle::ensure(|| false)
        } else {
            lifecycle::stop()
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn verify_definitions() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let _lock = crate::MAINTENANCE.try_lock().map_err(|_| "Wait for the current scan or update to finish.".to_string())?;
        updates::fingerprint(&updates::root()?)
    }).await.map_err(|e| e.to_string())?
}
