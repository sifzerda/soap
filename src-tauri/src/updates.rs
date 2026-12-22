use std::sync::atomic::{AtomicBool, Ordering};
use tauri::ipc::Channel;
use tauri_plugin_updater::UpdaterExt;

static ACTIVE: AtomicBool = AtomicBool::new(false);
struct Task;
impl Drop for Task {
    fn drop(&mut self) {
        ACTIVE.store(false, Ordering::Release);
    }
}

#[tauri::command]
pub async fn soap_update(
    app: tauri::AppHandle,
    expected: Option<(String, String)>,
    progress: Channel<(u64, Option<u64>)>,
) -> Result<Option<(String, String, String)>, String> {
    if ACTIVE.swap(true, Ordering::AcqRel) {
        return Err("Another update request is running.".into());
    }
    let _task = Task;
    let config = &app.config().plugins.0;
    if config.get("updater").and_then(|c| c["pubkey"].as_str()).unwrap_or("").trim().is_empty() {
        return Err("This build has no update signing key configured.".into());
    }
    let updater = app.updater_builder().timeout(std::time::Duration::from_secs(120))
        .build().map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let url = &update.download_url;
    let asset = if cfg!(feature = "combined") {
        "Soap-Combined-x64-setup.exe"
    } else {
        "Soap-x64-setup.exe"
    };
    let path = format!("/sifzerda/soap/releases/download/v{}/{asset}", update.version);
    if url.scheme() != "https" || url.host_str() != Some("github.com") || url.port().is_some()
        || url.path() != path || url.query().is_some() || url.fragment().is_some()
        || !url.username().is_empty() || url.password().is_some()
    {
        return Err("Unexpected Soap release location.".into());
    }
    let notes = update.body.as_deref().unwrap_or_default().chars().take(4000).collect::<String>();
    let Some((version, signature)) = expected else {
        return Ok(Some((update.version.clone(), update.signature.clone(), notes)));
    };
    if version != update.version || signature != update.signature {
        return Err("The release changed. Check again before installing.".into());
    }
    const BUSY: &str = "Finish scans and maintenance before installing.";
    drop(crate::error::maintenance(BUSY).map_err(|_| BUSY.to_string())?);
    let mut received = 0u64;
    let bytes = update.download(|size, total| {
        received += size as u64;
        let _ = progress.send((received, total));
    }, || {}).await.map_err(|e| e.to_string())?;
    let _guard = crate::error::maintenance(BUSY).map_err(|_| BUSY.to_string())?;
    update.install(bytes).map_err(|e| e.to_string())?;
    Ok(Some((version, signature, notes)))
}
