use crate::error::{AppError, AppResult, blocking, maintenance};
pub(crate) mod client;
pub(crate) mod lifecycle;
mod models;
pub(crate) mod setup;
pub(crate) mod stream;
pub(crate) mod updates;

use std::path::Path;

use models::ClamAVStatus;

/* -------------------- ENGINE STATUS -------------------- */

#[tauri::command]
pub async fn get_clamav_status() -> AppResult<ClamAVStatus> {
    blocking(|| {
        let installed = Path::new(lifecycle::EXE).is_file();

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

        Ok(status)
    })
    .await
}
#[tauri::command]
pub async fn definition_status() -> AppResult<updates::Definitions> {
    blocking(|| {
        updates::inspect(&updates::root().map_err(AppError::ClamAv)?).map_err(AppError::ClamAv)
    })
    .await
}

#[tauri::command]
pub async fn update_definitions(
    on_progress: tauri::ipc::Channel<String>,
) -> AppResult<updates::Outcome> {
    blocking(move || {
        let _lock = maintenance("A scan or update is already running.")?;
        let _activity = lifecycle::Activity;
        updates::update(|step| {
            let _ = on_progress.send(step.to_owned());
        })
        .map_err(AppError::ClamAv)
    })
    .await
}

#[tauri::command]
pub fn set_engine_idle(minutes: u64) -> AppResult<()> {
    lifecycle::configure(minutes).map_err(AppError::ClamAv)
}

#[tauri::command]
pub async fn control_engine(start: bool) -> AppResult<()> {
    blocking(move || {
        let _lock = maintenance("Wait for the current scan, update or engine action to finish.")?;
        if start {
            lifecycle::ensure(|| false)
        } else {
            lifecycle::stop()
        }
        .map_err(AppError::ClamAv)
    })
    .await
}

#[tauri::command]
pub async fn verify_definitions() -> AppResult<String> {
    blocking(|| {
        let _lock = maintenance("Wait for the current scan or update to finish.")?;
        updates::fingerprint(&updates::root().map_err(AppError::ClamAv)?).map_err(AppError::ClamAv)
    })
    .await
}

#[tauri::command]
pub async fn inspect_clamav_setup() -> AppResult<setup::Setup> {
    blocking(|| {
        let root = updates::root().map_err(AppError::ClamAv)?;
        Ok(setup::inspect(&root))
    })
    .await
}

#[tauri::command]
pub async fn prepare_clamav(repair: bool) -> AppResult<Vec<String>> {
    blocking(move || {
        let _lock = maintenance("Finish the current scan, update or engine action first.")?;
        if lifecycle::snapshot() != (None, false) || client::connect().is_ok() {
            return Err(AppError::Invalid("Stop the engine before changing local configuration."));
        }
        let root = updates::root().map_err(AppError::ClamAv)?;
        if repair { setup::repair(&root) } else { setup::prepare(&root) }
            .map_err(AppError::from)
    }).await
}
