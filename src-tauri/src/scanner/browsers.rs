use super::*;

#[derive(Clone, Serialize)]
pub struct Cache {
    id: String,
    browser: &'static str,
    profile: String,
    kind: &'static str,
    running: Option<bool>,
    #[serde(skip)]
    pub(super) root: PathBuf,
    #[serde(skip)]
    pub(super) exe: &'static str,
    #[serde(skip)]
    pub(super) category: Category,
}

static TARGETS: Mutex<Vec<Cache>> = Mutex::new(Vec::new());

#[cfg(windows)]
fn processes() -> Option<HashSet<String>> {
    use windows_sys::Win32::{
        Foundation::{CloseHandle, GetLastError, INVALID_HANDLE_VALUE, ERROR_NO_MORE_FILES},
        System::Diagnostics::ToolHelp::*,
    };
    // Read executable basenames from a finite snapshot. Never open or stop an application.
    unsafe {
        let handle = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if handle == INVALID_HANDLE_VALUE { return None; }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = size_of::<PROCESSENTRY32W>() as u32;
        let mut names = HashSet::new();
        let mut ok = Process32FirstW(handle, &mut entry);
        while ok != 0 {
            let end = entry.szExeFile.iter().position(|c| *c == 0).unwrap_or(entry.szExeFile.len());
            names.insert(String::from_utf16_lossy(&entry.szExeFile[..end]).to_ascii_lowercase());
            ok = Process32NextW(handle, &mut entry);
        }
        let complete = GetLastError() == ERROR_NO_MORE_FILES && !names.is_empty();
        CloseHandle(handle);
        complete.then_some(names)
    }
}

#[cfg(not(windows))]
fn processes() -> Option<HashSet<String>> { None }

pub(super) fn closed(exe: &str) -> bool {
    processes().is_some_and(|names| !names.contains(exe))
}

fn profile_allowed(name: &str, firefox: bool) -> bool {
    if firefox {
        return !name.is_empty() && !name.starts_with('.') && !name.ends_with([' ', '.'])
            && !name.contains(['/', '\\', ':']);
    }
    name == "Default" || name.strip_prefix("Profile ").is_some_and(|n|
        !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
}

pub(super) fn cache_name(name: &str, firefox: bool) -> bool {
    if firefox {
        return name.len() == 40 && name.bytes().all(|b| b.is_ascii_hexdigit());
    }
    let Some((stem, suffix)) = name.split_once('_') else { return false };
    stem.len() == 16 && stem.bytes().all(|b| b.is_ascii_hexdigit()) && matches!(suffix,"0"|"1"|"s")
}

pub(super) fn target(id: &str) -> AppResult<Cache> {
    TARGETS.lock().map_err(|_| AppError::Busy("Another cleanup operation is running."))?.iter().find(|c| c.id == id)
        .cloned().ok_or(AppError::Invalid("Refresh the cache list."))
}

const APPLICATIONS: &[(&str, &str, &str)] = &[
    ("Discord", "discord.exe", "discord"),
    ("Slack", "slack.exe", "Slack"),
    ("Visual Studio Code", "code.exe", "Code"),
    ("GitHub Desktop", "githubdesktop.exe", "GitHub Desktop"),
    ("Obsidian", "obsidian.exe", "obsidian"),
    ("Postman", "postman.exe", "Postman"),
    ("Notion", "notion.exe", "Notion"),
    ("Figma", "figma.exe", "Figma"),
];

// Profile discovery only. Never infer uninstall status for these editions.
const EXTRA_CACHES: &[(&str, &str, &str)] = &[
    ("VS Code Insiders", "code - insiders.exe", "Code - Insiders"),
    ("Discord Canary", "discordcanary.exe", "discordcanary"),
    ("Discord PTB", "discordptb.exe", "discordptb"),
];

const CACHE_FOLDERS: &[(&str, &str)] = &[
    ("Web cache", "Cache/Cache_Data"),
    ("Script cache", "Code Cache/js"),
    ("WebAssembly cache", "Code Cache/wasm"),
];

fn application_targets(base: &Path, rules: &Exclusions, names: Option<&HashSet<String>>) -> Vec<Cache> {
    let mut found = Vec::new();
    for &(browser, exe, directory) in APPLICATIONS.iter().chain(EXTRA_CACHES) {
        for &(kind, suffix) in CACHE_FOLDERS {
            let root = base.join(directory).join(suffix);
            if validate_root(&root, rules).is_err() { continue; }
            found.push(Cache {
                id: uuid::Uuid::new_v4().to_string(),
                browser, profile: "Desktop".to_owned(), kind,
                running: names.map(|s| s.contains(exe)), root, exe, category: Category::Chromium,
            });
        }
    }
    found
}

fn store_targets(found: Vec<Cache>) -> AppResult<Vec<Cache>> {
    *TARGETS.lock().map_err(|_| AppError::Busy("Another cleanup operation is running."))? = found.clone();
    Ok(found)
}

#[tauri::command]
pub async fn browser_caches(applications: Option<bool>, exclusions: Vec<Rule>) -> AppResult<Vec<Cache>> {
    blocking(move || {
        let base = dirs::data_local_dir().ok_or(AppError::NoProfile)?;
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        let names = processes();
        if applications.unwrap_or(false) {
            let roaming = dirs::data_dir().ok_or(AppError::NoProfile)?;
            // Scope this release to the standard local profile, never a redirected network share.
            let home = dirs::home_dir().ok_or(AppError::NoProfile)?;
            if roaming != home.join("AppData").join("Roaming") {
                return Err(AppError::Invalid("Redirected application profiles are unsupported."));
            }
            return store_targets(application_targets(&roaming, &rules, names.as_ref()));
        }
        let mut found = Vec::new();
        for (browser, exe, location) in [
            ("Chrome", "chrome.exe", "Google/Chrome/User Data"),
            ("Chrome Beta", "chrome.exe", "Google/Chrome Beta/User Data"),
            ("Chrome Dev", "chrome.exe", "Google/Chrome Dev/User Data"),
            ("Chrome Canary", "chrome.exe", "Google/Chrome SxS/User Data"),
            ("Edge", "msedge.exe", "Microsoft/Edge/User Data"),
            ("Brave", "brave.exe", "BraveSoftware/Brave-Browser/User Data"),
            ("Vivaldi", "vivaldi.exe", "Vivaldi/User Data"),
            ("Firefox", "firefox.exe", "Mozilla/Firefox/Profiles"),
            ("Opera", "opera.exe", "Opera Software/Opera Stable"),
        ] {
            let dir = base.join(location);
            if validate_root(&dir, &rules).is_err() { continue; }
            let firefox = browser == "Firefox";
            let mut profiles = Vec::new();
            if browser == "Opera" { profiles.push(("Standard".to_owned(), dir.clone())); }
            if let Ok(entries) = fs::read_dir(&dir) {
                for item in entries.take(512).flatten() {
                    let Ok(name) = item.file_name().into_string() else { continue };
                    if profile_allowed(&name, firefox) && validate_root(&item.path(), &rules).is_ok() {
                        profiles.push((name, item.path()));
                    }
                    if profiles.len() >= 64 { break; }
                }
            }
            profiles.sort();
            let folders: &[(&str, &str)] = if firefox {
                &[("Web cache","cache2/entries")]
            } else {
                CACHE_FOLDERS
            };
            for (profile, path) in profiles {
                for &(kind, suffix) in folders {
                    let root = path.join(suffix);
                    if validate_root(&root, &rules).is_ok() {
                        found.push(Cache {
                            id: uuid::Uuid::new_v4().to_string(), browser, profile: profile.clone(), kind,
                            running: names.as_ref().map(|s| s.contains(exe)), root, exe,
                            category: if firefox { Category::Firefox } else { Category::Chromium },
                        });
                    }
                }
            }
        }
        store_targets(found)
    }).await
}

#[cfg(test)]
#[path = "../../tests/suite/browsers.rs"]
mod tests;

#[path = "leftovers.rs"]
pub mod leftovers;
