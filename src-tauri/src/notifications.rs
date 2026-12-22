#[tauri::command]
pub fn send_notice(app: tauri::AppHandle, kind: String) -> Result<(), String> {
    let message = match kind.as_str() {
        "completed" => "Scan finished. Open Soap Shield for coverage and results.",
        "findings" => "Scan found items for review. Open Soap Shield to inspect them.",
        "definitions" => "ClamAV daily definitions updated.",
        "test" => "Test notification from Soap Shield.",
        _ => return Err("Unknown notification type.".into()),
    };
    #[cfg(windows)]
    {
        show(&app.config().identifier, message).map_err(|error| error.to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = (app, message);
        Err("Desktop notifications require Windows.".into())
    }
}

#[cfg(windows)]
fn show(id: &str, message: &str) -> windows::core::Result<()> {
    use windows::{
        Data::Xml::Dom::XmlDocument,
        UI::Notifications::{ToastNotification, ToastNotificationManager},
        core::HSTRING,
    };
    let document = XmlDocument::new()?;
    // Only fixed strings from send_notice may enter this XML.
    document.LoadXml(&HSTRING::from(format!(
        r#"<toast><visual><binding template="ToastGeneric"><text>Soap Shield</text><text>{message}</text></binding></visual></toast>"#
    )))?;
    let toast = ToastNotification::CreateToastNotification(&document)?;
    let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(id))?;
    notifier.Show(&toast)
}
