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

fn measure(root: PathBuf, tool: &'static str, rules: &Exclusions, budget: &mut usize) -> Option<Usage> {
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
            let Some(folder) = app.dialog().file().set_title("Select a project root").blocking_pick_folder() else {
                return Ok(None);
            };
            let root = folder.into_path().map_err(|_| AppError::Invalid("Choose a local project directory."))?;
            if root.parent().is_none() || root.to_string_lossy().starts_with(r"\\") {
                return Err(AppError::Invalid("Select a project folder below a local drive root."));
            }
            validate_root(&root, &rules)?;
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

#[cfg(test)]
#[path = "../../tests/suite/developer.rs"]
mod tests;
