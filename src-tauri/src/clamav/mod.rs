pub(crate) mod client;
mod models;
pub(crate) mod stream;

use std::path::Path;

use models::ClamAVStatus;

/* -------------------- ENGINE STATUS -------------------- */

#[tauri::command]
pub async fn get_clamav_status() -> Result<ClamAVStatus, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let installed = Path::new(
            r"C:\Program Files\ClamAV\clamd.exe"
        ).is_file();

        let mut status = ClamAVStatus {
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

        status.running = true;

        match client::version() {
            Ok(response) => {
                let mut parts = response.splitn(3, '/');

                status.version = parts.next()
                    .map(|value| value.trim().to_string());

                status.database_version = parts.next()
                    .map(|value| value.trim().to_string());

                status.database_date = parts.next()
                    .map(|value| value.trim().to_string());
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