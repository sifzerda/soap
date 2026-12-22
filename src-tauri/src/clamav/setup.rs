use super::{lifecycle, updates};
use serde::Serialize;
use std::{
    fs,
    io::{self, Write},
    path::Path,
};

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Setup {
    root: String,
    pub daemon: bool,
    pub updater: bool,
    pub missing: Vec<String>,
    pub issues: Vec<String>,
}

fn linked(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        meta.file_attributes() & 0x400 != 0
    }
    #[cfg(not(windows))]
    meta.is_symlink()
}

fn check_folder(path: &Path) -> io::Result<()> {
    for part in path.ancestors().collect::<Vec<_>>().into_iter().rev() {
        match fs::symlink_metadata(part) {
            Ok(meta) if linked(&meta) || !meta.is_dir() => {
                return Err(io::Error::other(
                    "Setup requires ordinary folders without links or junctions.",
                ));
            }
            Ok(_) => (),
            Err(e) if e.kind() == io::ErrorKind::NotFound => break,
            Err(e) => return Err(e),
        }
    }
    Ok(())
}

fn check_location(root: &Path) -> io::Result<()> {
    root.to_str()
        .filter(|s| {
            root.is_absolute() && !root.components().any(|part| part == std::path::Component::ParentDir) && !s.contains(['#', '"']) && !s.chars().any(char::is_control)
        })
        .ok_or_else(|| io::Error::other("ClamAV cannot use this configuration path."))?;
    check_folder(&root.join("database"))?;
    check_folder(&root.join("logs"))?;
    Ok(())
}

fn check_file(root: &Path, name: &str) -> Result<bool, String> {
    let file = root.join(name);
    match fs::symlink_metadata(&file) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(false),
        Err(e) => return Err(e.to_string()),
        Ok(meta) if linked(&meta) || !meta.is_file() || meta.len() > 1024 * 1024 => {
            return Err("Expected a regular configuration file up to 1 MiB.".into());
        }
        _ => (),
    }
    let text = fs::read_to_string(&file).map_err(|e| e.to_string())?;
    let mut db = None;
    let mut mirror = false;
    for raw in text.lines() {
        let line = raw.split('#').next().unwrap_or_default().trim();
        let (key, value) = line.split_once(char::is_whitespace).unwrap_or((line, ""));
        let value = value.trim().trim_matches('"');
        match key.to_ascii_lowercase().as_str() {
            "include" => return Err("Use a standalone managed configuration.".into()),
            "example" => {
                return Err("Remove the Example directive after configuring this file.".into());
            }
            "databasedirectory" if db.is_some() => {
                return Err("Use one DatabaseDirectory.".into());
            }
            "databasedirectory" => db = Some(value),
            "databasemirror" | "privatemirror" if !value.is_empty() => mirror = true,
            _ => (),
        }
    }
    if name == "clamd.conf" {
        lifecycle::check_config(&text)?;
    } else if !mirror {
        return Err("Check the FreshClam mirror settings.".into());
    }
    let expected = root.join("database");
    if db.map(Path::new) != Some(expected.as_path()) {
        return Err(format!(
            "Check DatabaseDirectory. Soap reads {}.",
            expected.display()
        ));
    }
    Ok(true)
}

pub fn inspect(root: &Path) -> Setup {
    let mut setup = Setup {
        root: root.display().to_string(),
        daemon: Path::new(lifecycle::EXE).is_file(),
        updater: Path::new(updates::EXE).is_file(),
        ..Default::default()
    };
    if let Err(e) = check_location(root) {
        setup.issues.push(e.to_string());
        return setup;
    }
    for folder in ["database", "logs"] {
        if !root.join(folder).is_dir() {
            setup.missing.push(format!("{folder}/"));
        }
    }
    for name in ["clamd.conf", "freshclam.conf"] {
        match check_file(root, name) {
            Ok(false) => setup.missing.push(name.into()),
            Ok(true) => (),
            Err(e) => setup.issues.push(format!("{name} — {e}")),
        }
    }
    setup
}

// Only fixed filenames under Soap's per-user directory. Never truncate user settings.
pub fn prepare(root: &Path) -> io::Result<Vec<String>> {
    configure(root, false)
}

pub fn repair(root: &Path) -> io::Result<Vec<String>> {
    configure(root, true)
}

fn configure(root: &Path, repair: bool) -> io::Result<Vec<String>> {
    check_location(root)?;
    let db = root.join("database");
    let logs = root.join("logs");
    for dir in [&db, &logs] {
        fs::create_dir_all(dir)?;
        check_folder(dir)?;
    }
  
    let common = format!("DatabaseDirectory \"{}\"\nLogTime yes\n", db.display());
    let daemon = format!("{common}TCPAddr 127.0.0.1\nTCPSocket 3310\nForeground yes\nStreamMaxLength 100M\nScanArchive yes\nHeuristicAlerts yes\nAlertEncryptedArchive yes\nAlertExceedsMax yes\nMaxScanSize 256M\nMaxFileSize 100M\nMaxFiles 5000\nMaxRecursion 8\nMaxScanTime 45000\nLogFile \"{}\"\n", logs.join("clamd.log").display());
    let updater = format!("{common}DatabaseMirror database.clamav.net\nUpdateLogFile \"{}\"\n", logs.join("freshclam.log").display());
    let mut created = Vec::new();
   
    for (name, body) in [("clamd.conf", daemon), ("freshclam.conf", updater)] {
        let path = root.join(name);
        let replace = match check_file(root, name) {
            Ok(true) => continue,
            Ok(false) => false,
            Err(_) if !repair => continue,
            Err(_) => {
                let meta = fs::symlink_metadata(&path)?;
                if linked(&meta) || !meta.is_file() || meta.len() > 1024 * 1024 {
                    return Err(io::Error::other("Repair requires regular configuration files under 1 MiB."));
                }
                true
            }
        };
        let key = uuid::Uuid::new_v4();
        let temp = root.join(format!("{name}.{key}.tmp"));
        let mut file = fs::File::create_new(&temp)?;
        let write = file.write_all(body.as_bytes()).and_then(|_| file.sync_all());
        drop(file);
        if let Err(error) = write {
            let _ = fs::remove_file(&temp);
            return Err(error);
        }
        let backup = root.join(format!("{name}.{key}.bak"));
        let result = (|| -> io::Result<()> {
            if replace {
                fs::rename(&path, &backup)?;
            }
            // Publish without overwriting a file created by another process.
            if let Err(error) = fs::hard_link(&temp, &path) {
                if replace && fs::hard_link(&backup, &path).is_err() {
                    return Err(io::Error::other(format!("Restore the original from {}", backup.display())));
                }
                return Err(error);
            }
            if replace {
                created.push(format!("Repaired {name}. Backup at {}", backup.display()));
            } else {
                created.push(name.into());
            }
            Ok(())
        })();
        let _ = fs::remove_file(&temp);
        result?;
    }
    Ok(created)
}

#[cfg(test)]
#[path = "../../tests/suite/clamav_setup.rs"]
mod tests;
