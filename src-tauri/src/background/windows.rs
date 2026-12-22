use super::{
    Preferences,
    policy::{self, Action},
};
use auto_launch::{AutoLaunch, WindowsEnableMode};
use std::sync::atomic::{AtomicU8, Ordering};
use tauri::{
    AppHandle, Emitter, Manager, WindowEvent,
    menu::MenuBuilder,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tauri_plugin_dialog::DialogExt;
use winreg::{RegKey, enums::HKEY_CURRENT_USER};

const KEY: &str = r"Software\com.sifzerda.soap";
const TRAY: &str = "soap-main";
const MIN: u8 = 1;
const CLOSE: u8 = 2;
static FLAGS: AtomicU8 = AtomicU8::new(0);

fn startup() -> Result<AutoLaunch, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let path = exe.to_str().ok_or("Unsupported application path.")?;
    Ok(AutoLaunch::new(
        "Soap (com.sifzerda.soap)",
        path,
        WindowsEnableMode::CurrentUser,
        &[] as &[&str],
    ))
}

pub fn settings(
    app: &AppHandle,
    setting: Option<&str>,
    enabled: Option<bool>,
) -> Result<Preferences, String> {
    let available = app.tray_by_id(TRAY).is_some();
    if let Some(key) = setting {
        let on = enabled.ok_or("Missing preference value.")?;
        match key {
            "startup" if !cfg!(debug_assertions) => {
                let launcher = startup()?;
                if on {
                    launcher.enable()
                } else {
                    launcher.disable()
                }
                .map_err(|e| e.to_string())?;
            }
            "minimise" | "close" => {
                if on && !available {
                    return Err("The tray icon is unavailable.".into());
                }
                let bit = if key == "close" { CLOSE } else { MIN };
                let old = FLAGS.load(Ordering::Acquire);
                let flags = if on { old | bit } else { old & !bit };
                RegKey::predef(HKEY_CURRENT_USER)
                    .create_subkey(KEY)
                    .and_then(|(key, _)| key.set_value("TrayOptions", &u32::from(flags)))
                    .map_err(|e| e.to_string())?;
                FLAGS.store(flags, Ordering::Release);
            }
            _ => return Err("Unavailable background preference.".into()),
        }
    }
    let mut warning = None;
    let startup = if cfg!(debug_assertions) {
        None
    } else {
        match startup().and_then(|l| l.is_enabled().map_err(|e| e.to_string())) {
            Ok(value) => Some(value),
            Err(e) => {
                warning = Some(e);
                None
            }
        }
    };
    let flags = FLAGS.load(Ordering::Acquire);
    Ok(Preferences {
        executable: if cfg!(debug_assertions) {
            None
        } else {
            std::env::current_exe().ok().and_then(|p| p.into_os_string().into_string().ok())
        },
        available,
        minimise: flags & MIN != 0,
        close: flags & CLOSE != 0,
        startup,
        warning,
    })
}

fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
fn busy_message(app: &AppHandle) {
    show(app);
    app.dialog()
        .message("Finish or cancel the scan, or wait for maintenance to finish before quitting.")
        .title(if cfg!(feature = "combined") { "Soap is busy" } else { "Soap Shield is busy" })
        .show(|_| {});
}

fn close_action(app: &AppHandle, explicit: bool) -> Action {
    let available = app.tray_by_id(TRAY).is_some();
    let keep = FLAGS.load(Ordering::Acquire) & CLOSE != 0;
    policy::close(
        available,
        keep,
        crate::MAINTENANCE.try_lock().is_err(),
        explicit,
    )
}

pub fn window_event(window: &tauri::Window, event: &WindowEvent) {
    if window.label() != "main" {
        return;
    }
    let app = window.app_handle();
    match event {
        WindowEvent::CloseRequested { api, .. } => match close_action(app, false) {
            Action::Hide => {
                api.prevent_close();
                if window.hide().is_err() {
                    show(app);
                }
            }
            Action::Busy => {
                api.prevent_close();
                busy_message(app);
            }
            _ => {}
        },
        WindowEvent::Resized(_)
            if FLAGS.load(Ordering::Acquire) & MIN != 0
                && policy::minimise(
                    app.tray_by_id(TRAY).is_some(),
                    true,
                    window.is_minimized().unwrap_or(false),
                ) =>
        {
            let _ = window.hide();
        }
        _ => {}
    }
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let menu = MenuBuilder::new(app)
        .text("soap-open", if cfg!(feature = "combined") { "Open Soap" } else { "Open Soap Shield" })
        .text("soap-scan", "View scanner")
        .text("soap-settings", "Settings")
        .separator()
        .text("soap-hide", "Hide to tray")
        .text("soap-quit", if cfg!(feature = "combined") { "Quit Soap" } else { "Quit Soap Shield" })
        .build()?;
    let Some(icon) = app.default_window_icon() else {
        return Ok(());
    };
    TrayIconBuilder::with_id(TRAY)
        .icon(icon.clone())
        .tooltip(if cfg!(feature = "combined") { "Soap" } else { "Soap Shield" })
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "soap-open" => show(app),
            "soap-scan" | "soap-settings" => {
                show(app);
                let page = if event.id().as_ref() == "soap-scan" {
                    "scan"
                } else {
                    "settings"
                };
                let _ = app.emit("soap-page", page);
            }
            "soap-hide" => {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            "soap-quit" => match close_action(app, true) {
                Action::Quit => app.exit(0),
                Action::Busy => busy_message(app),
                _ => {}
            },
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                show(tray.app_handle());
            }
        })
        .build(app)?;
    let flags = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(KEY)
        .and_then(|k| k.get_value::<u32, _>("TrayOptions"))
        .unwrap_or(0);
    FLAGS.store((flags as u8) & (MIN | CLOSE), Ordering::Release);
    // Hidden WebViews may throttle JavaScript intervals. Reuse the same due checks.
    let handle = app.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(std::time::Duration::from_secs(30));
            let Some(main) = handle.get_webview_window("main") else {
                break;
            };
            if !main.is_visible().unwrap_or(true) || main.is_minimized().unwrap_or(false) {
                let _ = handle.emit("soap-background-tick", ());
            }
        }
    });
    Ok(())
}
