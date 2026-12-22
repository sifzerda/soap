#[path = "developer.rs"]
pub mod developer;
#[path = "browsers.rs"]
pub mod browsers;
use super::exclusions::{Exclusions, Rule};
use crate::error::{AppError, AppResult, blocking};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, path::PathBuf, sync::Mutex, time::Instant};

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Category { Temp, Dumps, Reports, Thumbnails, Chromium, Firefox, NpmLogs, VsLogs }

impl Category {
    fn root(self) -> AppResult<PathBuf> {
        let base = dirs::data_local_dir().ok_or(AppError::NoProfile)?;
        Ok(base.join(match self {
            Self::Chromium | Self::Firefox => return Err(AppError::Invalid("Choose a discovered cache.")),
            Self::NpmLogs => "npm-cache/_logs",
            Self::VsLogs => "Temp/servicehub/logs",
            Self::Temp => "Temp",
            Self::Dumps => "CrashDumps",
            Self::Reports => "Microsoft/Windows/WER/ReportArchive",
            Self::Thumbnails => "Microsoft/Windows/Explorer",
        }))
    }

    fn accepts(self, path: &Path) -> bool {
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else { return false };
        if name.starts_with('.') || name.ends_with([' ', '.']) || name.contains(':') { return false; }
        let name = name.to_ascii_lowercase();
        match self {
            Self::Chromium => browsers::cache_name(&name, false),
            Self::Firefox => browsers::cache_name(&name, true),
            Self::NpmLogs => name.ends_with(".log") && name.contains("-debug-")
                && name.as_bytes().first().is_some_and(u8::is_ascii_digit),
            Self::VsLogs => name.ends_with(".log"),
            Self::Temp => name.ends_with(".tmp") || name.ends_with(".temp"),
            Self::Dumps => name.ends_with(".dmp") || name.ends_with(".mdmp"),
            Self::Reports => name.ends_with(".wer"),
            Self::Thumbnails => name.starts_with("thumbcache_") && name.ends_with(".db"),
        }
    }
}

struct Snapshot {
    browser: Option<browsers::Cache>,
    token: String,
    when: Instant,
    root: PathBuf,
    category: Category,
    items: Vec<Candidate>,
}
static PLAN: Mutex<Option<Snapshot>> = Mutex::new(None);

use std::{fs, path::Path, time::SystemTime};

const MAX_ENTRIES: usize = 20_000;
const MAX_ROWS: usize = 500;
const DAY: u64 = 86_400;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Candidate {
    #[serde(skip)]
    modified: SystemTime,
    #[serde(skip)]
    created: Option<SystemTime>,
    name: String,
    bytes: u64,
    age_days: u64,
}

#[derive(Default, Serialize)]
pub struct Preview {
    token: String,
    folder: String,
    examined: usize,
    skipped: usize,
    errors: usize,
    limited: bool,
    items: Vec<Candidate>,
}

fn protected(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // Hidden, system, reparse point, offline and recall-on-access files.
        if meta.file_attributes() & (0x2 | 0x4 | 0x400 | 0x1000 | 0x40000 | 0x400000) != 0 {
            return true;
        }
    }
    meta.is_symlink() || meta.permissions().readonly()
}

fn validate_root(root: &Path, rules: &Exclusions) -> AppResult<()> {
    if !root.is_absolute() || rules.under_folder(root) {
        return Err(AppError::Invalid("The selected folder is unavailable or excluded."));
    }
    for dir in root.ancestors() {
        let meta = fs::symlink_metadata(dir)?;
        if !meta.is_dir() || meta.is_symlink() {
            return Err(AppError::Invalid("Linked folders are skipped."));
        }
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if meta.file_attributes() & 0x400 != 0 {
                return Err(AppError::Invalid("Redirected folders are skipped."));
            }
        }
    }
    Ok(())
}

fn inspect(root: &Path, days: u32, rules: &Exclusions, now: SystemTime, category: Category) -> AppResult<Preview> {
    if !matches!(days, 7 | 14 | 30 | 90) {
        return Err(AppError::Invalid("Choose a supported age."));
    }
    validate_root(root, rules)?;
    let mut out = Preview { folder: root.display().to_string(), token: uuid::Uuid::new_v4().to_string(), ..Preview::default() };
    let mut pending = vec![root.to_path_buf()];
    while let Some(folder) = pending.pop() {
        if validate_root(&folder, rules).is_err() { out.skipped += 1; continue; }
        let entries = match fs::read_dir(&folder) {
            Ok(entries) => entries,
            Err(e) if folder == root => return Err(e.into()),
            Err(_) => { out.errors += 1; continue; }
        };
        for entry in entries {
            if out.examined >= MAX_ENTRIES || out.items.len() >= MAX_ROWS {
                out.limited = true;
                break;
            }
            out.examined += 1;
            let Ok(entry) = entry else { out.errors += 1; continue };
            let path = entry.path();
            let Ok(meta) = fs::symlink_metadata(&path) else { out.errors += 1; continue };
            if protected(&meta) || rules.under_folder(&path) {
                out.skipped += 1;
                continue;
            }
            if meta.is_dir() && folder == root && matches!(category, Category::Reports) {
                if pending.len() < 500 { pending.push(path); } else { out.limited = true; }
                continue;
            }
            if !meta.is_file() || meta.len() == 0 || !category.accepts(&path) || rules.file(&path) {
                out.skipped += 1;
                continue;
            }
            let Some(name) = path.strip_prefix(root).ok().and_then(Path::to_str) else { out.skipped += 1; continue };
            let Ok(modified) = meta.modified() else { out.errors += 1; continue };
            let age_days = now.duration_since(modified).unwrap_or_default().as_secs() / DAY;
            if age_days < u64::from(days) { out.skipped += 1; continue; }
            out.items.push(Candidate { modified, created: meta.created().ok(), name: name.to_owned(), bytes: meta.len(), age_days });
        }
        if out.examined >= MAX_ENTRIES || out.items.len() >= MAX_ROWS {
            out.limited |= !pending.is_empty();
            break;
        }
    }
    out.items.sort_unstable_by_key(|item| std::cmp::Reverse(item.bytes));
    Ok(out)
}

#[tauri::command]
pub async fn preview_cleanup(cache_id: Option<String>, category: Category, days: u32, exclusions: Vec<Rule>) -> AppResult<Preview> {
    blocking(move || {
        let mut plan = PLAN.try_lock().map_err(|_| AppError::Busy("Another cleanup operation is running."))?;
        *plan = None;
        let browser = cache_id.as_deref().map(browsers::target).transpose()?;
        let (root, category) = match &browser {
            Some(cache) => (cache.root.clone(), cache.category),
            None => (category.root()?, category),
        };
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        let report = match inspect(&root, days, &rules, SystemTime::now(), category) {
            Err(AppError::Io(e)) if e.kind() == std::io::ErrorKind::NotFound => {
                return Err(AppError::Invalid("No local folder for this category. Nothing to clean."));
            }
            other => other?,
        };
        *plan = Some(Snapshot { browser, token: report.token.clone(), when: Instant::now(), root, category, items: report.items.clone() });
        Ok(report)
    }).await
}

#[derive(Serialize)]
pub struct Outcome {
    moved: usize,
    bytes: u64,
    skipped: Vec<String>,
    delta: Option<i64>,
}

fn unchanged(plan: &Snapshot, item: &Candidate, rules: &Exclusions) -> Option<PathBuf> {
    let path = plan.root.join(&item.name);
    if !path.starts_with(&plan.root) || !plan.category.accepts(&path) || rules.file(&path) {
        return None;
    }
    validate_root(path.parent()?, rules).ok()?;
    let meta = fs::symlink_metadata(&path).ok()?;
    if !meta.is_file() || protected(&meta) || meta.len() != item.bytes
        || meta.modified().ok()? != item.modified || meta.created().ok() != item.created {
        return None;
    }
    #[cfg(windows)]
    {
        use std::os::windows::{fs::OpenOptionsExt, io::AsRawHandle};
        use windows_sys::Win32::Storage::FileSystem::{GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION};
        let handle = fs::File::options().read(true).share_mode(0).custom_flags(0x00200000).open(&path).ok()?;
        let mut info = BY_HANDLE_FILE_INFORMATION::default();
        // The handle and output structure remain valid for the duration of this call.
        if unsafe { GetFileInformationByHandle(handle.as_raw_handle(), &mut info) } == 0 || info.nNumberOfLinks != 1 {
            return None;
        }
        let opened = handle.metadata().ok()?;
        if !opened.is_file() || protected(&opened) || opened.len() != item.bytes ||
            opened.modified().ok()? != item.modified || opened.created().ok() != item.created {
            return None;
        }
    }
    Some(path)
}

fn valid_selection(plan: &Snapshot, token: &str, indices: &[usize], confirmation: &str) -> bool {
    plan.token == token && plan.when.elapsed().as_secs() < 600
        && !indices.is_empty() && indices.len() <= MAX_ROWS
        && confirmation == format!("RECYCLE {}", indices.len())
        && indices.iter().all(|i| *i < plan.items.len())
        && indices.iter().collect::<HashSet<_>>().len() == indices.len()
}

#[cfg(windows)]
fn free_bytes(path: &Path) -> Option<i64> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    let mut available = 0u64;
    // Only the caller-available byte count is requested.
    let ok = unsafe { GetDiskFreeSpaceExW(wide.as_ptr(), &mut available, std::ptr::null_mut(), std::ptr::null_mut()) };
    (ok != 0).then_some(available as i64)
}

#[cfg(not(windows))]
fn free_bytes(_: &Path) -> Option<i64> { None }

fn recycle(path: &Path) -> bool {
    #[cfg(windows)]
    { trash::delete(path).is_ok() && matches!(fs::symlink_metadata(path), Err(e) if e.kind() == std::io::ErrorKind::NotFound) }
    #[cfg(not(windows))]
    { let _ = path; false }
}

#[tauri::command]
pub async fn recycle_selected(token: String, indices: Vec<usize>, confirmation: String, exclusions: Vec<Rule>) -> AppResult<Outcome> {
    blocking(move || {
        let _lock = crate::error::maintenance("Finish Shield scans and maintenance before recycling.")?;
        let mut guard = PLAN.try_lock().map_err(|_| AppError::Busy("Another cleanup operation is running."))?;
        let invalid = || AppError::Invalid("Selection expired or changed. Preview again.");
        let plan = guard.take().ok_or_else(invalid)?;
        if !valid_selection(&plan, &token, &indices, &confirmation) {
            return Err(invalid());
        }
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        match &plan.browser {
            Some(cache) if cache.root != plan.root || !browsers::closed(cache.exe) => {
                return Err(AppError::Invalid("Close the application and refresh. Spritz must confirm it has stopped."));
            }
            None if plan.category.root()? != plan.root => return Err(invalid()),
            _ => {}
        }
        if let Some(cache) = &plan.browser {
            browsers::leftovers::recheck(cache)?;
        }
        validate_root(&plan.root, &rules)?;
        let before = free_bytes(&plan.root);
        let mut result = Outcome { moved: 0, bytes: 0, skipped: Vec::new(), delta: None };
        let mut stopped = false;
        for (position, index) in indices.into_iter().enumerate() {
            if !stopped && position % 8 == 0 && plan.browser.as_ref().is_some_and(|c| !browsers::closed(c.exe)) {
                stopped = true;
            }
            let item = &plan.items[index];
            if !stopped && unchanged(&plan, item, &rules).is_some_and(|path| recycle(&path)) {
                result.moved += 1;
                result.bytes = result.bytes.saturating_add(item.bytes);
            } else {
                result.skipped.push(item.name.clone());
            }
        }
        result.delta = before.zip(free_bytes(&plan.root)).map(|(a,b)| b.saturating_sub(a));
        Ok(result)
    }).await
}

#[tauri::command]
pub async fn bin_summary() -> AppResult<(i64, i64)> {
    blocking(|| {
        #[cfg(windows)]
        {
            use windows_sys::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};
            let mut info = SHQUERYRBINFO { cbSize: size_of::<SHQUERYRBINFO>() as u32, i64Size: 0, i64NumItems: 0 };
            // Null requests the aggregate across drives. No bin contents are changed.
            if unsafe { SHQueryRecycleBinW(std::ptr::null(), &mut info) } == 0 {
                return Ok((info.i64NumItems, info.i64Size));
            }
        }
        Err(AppError::Invalid("Recycle Bin information unavailable."))
    }).await
}

#[cfg(test)]
#[path = "../../tests/suite/cleanup.rs"]
mod tests;

#[path = "startup.rs"]
pub mod startup;

#[path = "installed.rs"]
pub mod installed;
