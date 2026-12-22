use super::*;
use std::{collections::BTreeMap, io::{Read, Seek}};

#[derive(Serialize)]
struct Group {
    bytes: u64,
    paths: Vec<String>,
}

#[derive(Serialize)]
pub struct Report {
    folder: String,
    skipped: usize,
    partial: bool,
    groups: Vec<Group>,
}

fn open(path: &Path, bytes: u64, rules: &Exclusions) -> Option<fs::File> {
    validate_root(path.parent()?, rules).ok()?;
    let old = fs::symlink_metadata(path).ok()?;
    if !old.is_file() || old.len() != bytes || rules.file(path) { return None; }
    let mut options = fs::File::options();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::{MetadataExt, OpenOptionsExt};
        if old.file_attributes() & (0x400 | 0x1000 | 0x40000 | 0x400000) != 0 { return None; }
        options.share_mode(1).custom_flags(0x00200000);
    }
    let file = options.open(path).ok()?;
    #[cfg(windows)]
    {
        use std::os::windows::io::AsRawHandle;
        use windows_sys::Win32::Storage::FileSystem::{GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION};
        let mut info = BY_HANDLE_FILE_INFORMATION::default();
        // The handle remains open throughout this query.
        if unsafe { GetFileInformationByHandle(file.as_raw_handle(), &mut info) } == 0
            || info.nNumberOfLinks != 1 || info.dwFileAttributes & 0x400 != 0 { return None; }
    }
    let meta = file.metadata().ok()?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if meta.nlink() != 1 { return None; }
    }
    (meta.is_file() && meta.len() == bytes && meta.modified().ok()? == old.modified().ok()?).then_some(file)
}

fn equal(a: &mut fs::File, b: &mut fs::File, mut left: u64, buffer: &mut [u8], budget: &mut u64) -> std::io::Result<bool> {
    a.rewind()?;
    let (x,y) = buffer.split_at_mut(buffer.len()/2);
    while left > 0 {
        let n = left.min(x.len() as u64) as usize;
        *budget -= n as u64;
        a.read_exact(&mut x[..n])?;
        b.read_exact(&mut y[..n])?;
        if x[..n] != y[..n] { return Ok(false); }
        left -= n as u64;
    }
    Ok(true)
}

fn scan(root: PathBuf, rules: &Exclusions, minimum: u64, mut budget: u64) -> AppResult<Report> {
    let mut buckets = BTreeMap::<u64,Vec<PathBuf>>::new();
    let mut partial = false;
    let mut remaining = 10_000usize;
    let mut path_bytes = 4 * 1024 * 1024usize;
    let mut entries = 50_000;
    let summary = walk(root.clone(), "Duplicates", rules, &mut entries, |path,size| {
        if size < minimum.max(1) { return; }
        let len = path.as_os_str().len();
        if remaining == 0 || len > path_bytes { partial = true; return; }
        remaining -= 1;
        path_bytes -= len;
        buckets.entry(size).or_default().push(path.to_owned());
    }).ok_or(AppError::Invalid("Folder unavailable or excluded."))?;
    let mut report = Report { folder: summary.folder, groups: vec![], skipped: summary.skipped, partial: partial || summary.partial };
    let mut buffer = vec![0; 128 * 1024];
    let mut comparisons = 5000usize;
    let relative = |p: &Path| p.strip_prefix(&root).unwrap_or(p).display().to_string();
    'sizes: for (bytes, mut paths) in buckets.into_iter().rev() {
        if paths.len() < 2 { continue; }
        if bytes > budget { report.partial = true; continue; }
        paths.sort_unstable();
        while paths.len() > 1 {
            if comparisons == 0 || report.groups.len() >= 100 { report.partial = true; break 'sizes; }
            let Some(first) = paths.pop() else { break };
            let Some(mut a) = open(&first, bytes, rules) else { report.skipped += 1; continue };
            let mut group = Group { bytes, paths: vec![relative(&first)] };
            paths.retain(|other| {
                if comparisons == 0 || bytes > budget { report.partial = true; return true; }
                comparisons -= 1;
                let Some(mut b) = open(other, bytes, rules) else { report.skipped += 1; return false };
                match equal(&mut a, &mut b, bytes, &mut buffer, &mut budget) {
                    Ok(true) => { group.paths.push(relative(other)); false }
                    Ok(false) => true,
                    Err(_) => { report.skipped += 1; false }
                }
            });
            if group.paths.len() > 1 { report.groups.push(group); }
            if bytes > budget && paths.len() > 1 { report.partial = true; break; }
        }
    }
    report.groups.sort_by_key(|g| std::cmp::Reverse(g.bytes * (g.paths.len() - 1) as u64));
    Ok(report)
}

#[tauri::command]
pub async fn find_duplicates(app: tauri::AppHandle, exclusions: Vec<Rule>, minimum: u64) -> AppResult<Option<Report>> {
    static ACTIVE: Mutex<()> = Mutex::new(());
    blocking(move || {
        let _active = ACTIVE.try_lock().map_err(|_| AppError::Busy("A duplicate search is already running."))?;
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        let Some(root) = pick(&app, &rules)? else { return Ok(None) };
        scan(root, &rules, minimum, 4u64 << 30).map(Some)
    }).await
}

#[cfg(test)]
#[path = "../../tests/suite/duplicates.rs"]
mod tests;
