use super::*;
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize, Default)]
pub struct Usage {
    tool: &'static str,
    folder: String,
    files: usize,
    bytes: u64,
    skipped: usize,
    partial: bool,
}

pub(super) fn measure(root: PathBuf, tool: &'static str, rules: &Exclusions, budget: &mut usize) -> Option<Usage> {
    walk(root, tool, rules, budget, |_, _| {})
}

fn walk(root: PathBuf, tool: &'static str, rules: &Exclusions, budget: &mut usize,
        mut visit: impl FnMut(&Path, u64)) -> Option<Usage> {
    validate_root(&root, rules).ok()?;
    let mut row = Usage { tool, folder: root.display().to_string(), ..Usage::default() };
    let mut stack = vec![(root, 0u8)];
    let mut remaining = 50_000usize;
    while let Some((dir, depth)) = stack.pop() {
        if validate_root(&dir, rules).is_err() {
            row.skipped += 1;
            continue;
        }
        let Ok(entries) = fs::read_dir(&dir) else { row.skipped += 1; continue };
        for entry in entries {
            if *budget == 0 || remaining == 0 {
                row.partial = true;
                return Some(row);
            }
            remaining -= 1;
            *budget -= 1;
            let Ok(entry) = entry else { row.skipped += 1; continue };
            let path = entry.path();
            let Ok(meta) = fs::symlink_metadata(&path) else { row.skipped += 1; continue };
            // Windows folder read-only flags are common. Follow no links or cloud placeholders.
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                if meta.file_attributes() & (0x400 | 0x1000 | 0x40000 | 0x400000) != 0 {
                    row.skipped += 1;
                    continue;
                }
            }
            if meta.is_symlink() || rules.under_folder(&path) {
                row.skipped += 1;
            } else if meta.is_dir() {
                if depth >= 32 || stack.len() >= 4096 {
                    row.partial = true;
                    row.skipped += 1;
                } else {
                    stack.push((path, depth + 1));
                }
            } else if meta.is_file() && !rules.file(&path) {
                visit(&path, meta.len());
                row.files += 1;
                row.bytes = row.bytes.saturating_add(meta.len());
            } else {
                row.skipped += 1;
            }
        }
    }
    Some(row)
}

fn project_roots(root: &Path) -> Vec<(&'static str, PathBuf)> {
    [
        ("Rust", "target"), ("Tauri", "src-tauri/target"), ("JavaScript", "node_modules"),
        ("Web output", "dist"), ("Next.js", ".next"), ("Build output", "build"),
        ("Visual Studio", ".vs"), ("Object files", "obj"), ("Binaries", "bin"),
        ("Unreal binaries", "Binaries"), ("Unreal intermediate", "Intermediate"),
        ("Unreal cache", "DerivedDataCache"), ("Unity", "Library"), ("Python", "__pycache__"),
    ].into_iter().map(|(label, dir)| (label, root.join(dir))).collect()
}

#[tauri::command]
pub async fn developer_usage(app: tauri::AppHandle, project: bool, exclusions: Vec<Rule>) -> AppResult<Option<Vec<Usage>>> {
    blocking(move || {
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        let roots = if project {
            let Some(root) = pick(&app, &rules)? else { return Ok(None) };
            project_roots(&root)
        } else {
            let local = dirs::data_local_dir().ok_or(AppError::NoProfile)?;
            let home = dirs::home_dir().ok_or(AppError::NoProfile)?;
            vec![
                ("npm", local.join("npm-cache/_cacache")),
                ("Yarn Classic", local.join("Yarn/Cache")),
                ("Yarn", home.join(".yarn/berry/cache")),
                ("pnpm", local.join("pnpm/store")),
                ("pip", local.join("pip/Cache")),
                ("Cargo", home.join(".cargo/registry/cache")),
                ("Visual Studio", local.join("Microsoft/VisualStudio/Roslyn")),
                ("Unreal Engine", local.join("UnrealEngine/Common/DerivedDataCache")),
                ("Unity", local.join("Unity/cache")),
            ]
        };
        let mut budget = 200_000;
        Ok(Some(roots.into_iter().filter_map(|(tool, path)| measure(path, tool, &rules, &mut budget)).collect()))
    }).await
}

fn pick(app: &tauri::AppHandle, rules: &Exclusions) -> AppResult<Option<PathBuf>> {
    let Some(folder) = app.dialog().file().set_title("Choose a local folder").blocking_pick_folder() else {
        return Ok(None);
    };
    let root = folder.into_path().map_err(|_| AppError::Invalid("Choose a local directory."))?;
    if root.parent().is_none() || root.to_string_lossy().starts_with(r"\\") {
        return Err(AppError::Invalid("Select a folder below a local drive root."));
    }
    validate_root(&root, rules)?;
    Ok(Some(root))
}

#[derive(Serialize)]
pub struct DiskReport {
    summary: Usage,
    groups: std::collections::BTreeMap<&'static str, (u64, usize)>,
    largest: Vec<(u64, String)>,
    by_type: std::collections::BTreeMap<&'static str, Vec<(u64, String)>>,
    folders: Vec<(u64, String, usize)>,
    folder_count: usize,
    direct: (u64, usize),
}

fn kind(path: &Path) -> &'static str {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default();
    match ext.to_ascii_lowercase().as_str() {
        "mp4" | "mkv" | "mov" | "avi" | "webm" | "wmv" => "Video",
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "heic" | "bmp" | "svg" => "Images",
        "mp3" | "wav" | "m4a" | "ogg" | "flac" => "Audio",
        "zip" | "rar" | "7z" | "tar" | "gz" | "iso" => "Archives and images",
        "exe" | "msi" | "dll" | "msix" => "Programs and installers",
        "doc" | "docx" | "pdf" | "pptx" | "xlsx" | "txt" | "csv" => "Documents",
        _ => "Other",
    }
}

fn analyse(root: PathBuf, rules: &Exclusions, mut budget: usize) -> AppResult<DiskReport> {
    use std::{cmp::Reverse, collections::{BinaryHeap, BTreeMap}};
    let mut groups = BTreeMap::new();
    let mut heaps = BTreeMap::<_, BinaryHeap<Reverse<(u64, String)>>>::new();
    let mut totals = BTreeMap::<std::ffi::OsString, (u64, usize)>::new();
    let mut direct = (0u64, 0usize);
    let summary = walk(root.clone(), "Disk", rules, &mut budget, |path, bytes| {
        let category = kind(path);
        let group = groups.entry(category).or_insert((0u64, 0usize));
        group.0 = group.0.saturating_add(bytes);
        group.1 += 1;
        let Ok(relative) = path.strip_prefix(&root) else { return };
        let mut parts = relative.iter();
        let Some(first) = parts.next() else { return };
        let bucket = if parts.next().is_some() {
            match totals.get_mut(first) {
                Some(value) => value,
                None => totals.entry(first.to_owned()).or_default(),
            }
        } else {
            &mut direct
        };
        bucket.0 = bucket.0.saturating_add(bytes);
        bucket.1 += 1;
        let top = heaps.entry(category).or_default();
        if top.len() < 25 || top.peek().is_some_and(|Reverse((n, _))| bytes > *n) {
            top.push(Reverse((bytes, relative.display().to_string())));
            if top.len() > 25 { top.pop(); }
        }
    }).ok_or(AppError::Invalid("Folder unavailable or excluded."))?;
    let by_type: BTreeMap<_, Vec<(u64, String)>> = heaps.into_iter().map(|(key, heap)| {
        (key, heap.into_sorted_vec().into_iter().map(|Reverse(item)| item).collect())
    }).collect();
    let mut ranked: Vec<_> = by_type.values().flatten().collect();
    ranked.sort_unstable_by(|a, b| b.cmp(a));
    let largest = ranked.into_iter().take(25).cloned().collect();
    let folder_count = totals.len();
    let mut folders: Vec<_> = totals.into_iter().map(|(name, (bytes, count))| {
        (bytes, name.to_string_lossy().into_owned(), count)
    }).collect();
    folders.sort_unstable_by(|a,b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
    folders.truncate(100);
    Ok(DiskReport { summary, groups, largest, by_type, folders, folder_count, direct })
}

#[tauri::command]
pub async fn disk_usage(app: tauri::AppHandle, exclusions: Vec<Rule>) -> AppResult<Option<DiskReport>> {
    blocking(move || {
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        let Some(root) = pick(&app, &rules)? else { return Ok(None) };
        analyse(root, &rules, 50_000).map(Some)
    }).await
}

#[cfg(test)]
#[path = "../../tests/suite/developer.rs"]
mod tests;

#[path = "duplicates.rs"]
pub mod duplicates;
