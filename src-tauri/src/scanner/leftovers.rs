use super::*;
use super::super::{developer, installed};

const REVIEW: &str = "Possible leftover";

#[derive(Serialize)]
struct Config {
    name: &'static str,
    bytes: u64,
}

#[derive(Serialize)]
struct Row {
    name: &'static str,
    usage: developer::Usage,
    configs: Vec<Config>,
    caches: Vec<Cache>,
}

#[derive(Serialize)]
pub struct Report {
    rows: Vec<Row>,
    incomplete: bool,
    skipped: usize,
}

fn registered(name: &str, entries: &[String]) -> bool {
    let needle = name.to_ascii_lowercase().replace(' ', "");
    entries.iter().any(|entry| entry.to_ascii_lowercase().replace(' ', "").contains(&needle))
}

fn roaming() -> AppResult<PathBuf> {
    let home = dirs::home_dir().ok_or(AppError::NoProfile)?;
    let base = dirs::data_dir().ok_or(AppError::NoProfile)?;
    if base != home.join("AppData").join("Roaming") || base.to_string_lossy().starts_with(r"\\") {
        return Err(AppError::Invalid("Only a standard local roaming profile is supported."));
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;
        use std::os::windows::ffi::OsStrExt;
        let mut drive: Vec<u16> = base.as_os_str().encode_wide().take(3).collect();
        drive.push(0);
        // The drive root is NUL terminated. DRIVE_FIXED is 3.
        if drive.len() != 4 || drive[1] != 58 || drive[2] != 92 || unsafe { GetDriveTypeW(drive.as_ptr()) } != 3 {
            return Err(AppError::Invalid("Choose a local Windows profile."));
        }
    }
    Ok(base)
}

// Any evidence of an installation, including an inaccessible install path, blocks the match.
fn missing_binary(name: &str, exe: &str, directory: &str) -> Option<bool> {
    let local = dirs::data_local_dir()?;
    let program = match name {
        "Visual Studio Code" => "Microsoft VS Code",
        "GitHub Desktop" => "GitHubDesktop",
        _ => directory,
    };
    let mut paths = vec![local.join(program).join(exe),local.join("Programs").join(program).join(exe)];
    for variable in ["ProgramFiles","ProgramFiles(x86)"] {
        if let Some(base) = std::env::var_os(variable) {
            paths.push(PathBuf::from(base).join(program).join(exe));
        }
    }
    if matches!(name, "Discord" | "GitHub Desktop" | "Slack" | "Postman" | "Figma" | "Notion") {
        paths.push(local.join(program).join("Update.exe"));
    }
    for path in paths {
        match fs::symlink_metadata(path) {
            Ok(_) => return Some(false),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Err(_) => return None,
        }
    }
    Some(true)
}

fn settings(root: &Path, rules: &Exclusions) -> Vec<Config> {
    ["Preferences","Local State","settings.json","config.json","User/settings.json","User/keybindings.json"]
        .into_iter().filter_map(|name| {
            let path = root.join(name);
            validate_root(path.parent()?,rules).ok()?;
            if rules.file(&path) { return None; }
            let meta = fs::symlink_metadata(path).ok()?;
            (meta.is_file() && !protected(&meta)).then_some(Config { name, bytes: meta.len() })
        }).collect()
}

pub(in super::super) fn recheck(cache: &Cache) -> AppResult<()> {
    if cache.profile != REVIEW { return Ok(()); }
    let invalid = || AppError::Invalid("The installation status changed or could not be verified. Refresh Leftovers.");
    let &(name,exe,directory) = APPLICATIONS.iter().find(|entry| entry.0 == cache.browser).ok_or_else(invalid)?;
    let root = roaming()?.join(directory);
    let (entries,incomplete) = installed::registered_names();
    if incomplete || registered(name,&entries) || missing_binary(name,exe,directory) != Some(true)
        || !CACHE_FOLDERS.iter().any(|(_,suffix)| root.join(suffix) == cache.root) {
        return Err(invalid());
    }
    Ok(())
}

#[tauri::command]
pub async fn review_leftovers(exclusions: Vec<Rule>) -> AppResult<Report> {
    blocking(move || {
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        let base = roaming()?;
        let (entries,partial) = installed::registered_names();
        let names = processes();
        let incomplete = partial || names.is_none();
        let targets = if incomplete { Vec::new() } else { application_targets(&base,&rules,names.as_ref()) };
        let mut report = Report { rows: vec![], incomplete, skipped: 0 };
        let mut budget = 200_000;
        for &(name,exe,directory) in APPLICATIONS {
            if registered(name,&entries) || names.as_ref().is_some_and(|set| set.contains(exe)) { continue; }
            let root = base.join(directory);
            match validate_root(&root,&rules) {
                Ok(()) => (),
                Err(AppError::Io(e)) if e.kind() == std::io::ErrorKind::NotFound => continue,
                Err(_) => { report.skipped += 1; continue; }
            }
            match missing_binary(name,exe,directory) {
                Some(false) => continue,
                None => { report.skipped += 1; continue; }
                Some(true) => (),
            }
            let Some(usage) = developer::measure(root.clone(),name,&rules,&mut budget) else {
                report.skipped += 1;
                continue;
            };
            let caches = targets.iter().filter(|c| c.browser == name && c.running == Some(false))
                .cloned().map(|mut c| { c.profile = REVIEW.to_owned(); c }).collect();
            report.rows.push(Row { name, usage, configs: settings(&root,&rules), caches });
        }
        let offered = report.rows.iter().flat_map(|r| r.caches.iter().cloned()).collect();
        store_targets(offered)?;
        Ok(report)
    }).await
}

#[cfg(test)]
#[path = "../../tests/suite/leftovers.rs"]
mod tests;
