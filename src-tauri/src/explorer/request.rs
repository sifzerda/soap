use std::path::PathBuf;

pub fn parse(args: &[String]) -> Result<Option<String>, String> {
    if args.get(1).map(String::as_str) != Some("--scan") {
        return Ok(None);
    }
    if args.len() != 3 || !valid(&args[2]) {
        return Err("Expected one absolute local file or folder after --scan.".into());
    }
    Ok(Some(args[2].clone()))
}

fn valid(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() < 4 || !b[0].is_ascii_alphabetic() || &b[1..3] != b":\\" {
        return false;
    }
    s[3..].split('\\').all(|part| {
        let stem = part
            .split('.')
            .next()
            .unwrap_or_default()
            .trim_end()
            .to_ascii_uppercase();
        !part.is_empty()
            && !part.ends_with(['.', ' '])
            && !part
                .chars()
                .any(|c| c.is_control() || "<>:\"/|?*\u{fffd}".contains(c))
            && !matches!(
                stem.as_str(),
                "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
            )
            && !((stem.starts_with("COM") || stem.starts_with("LPT"))
                && matches!(
                    &stem[3..],
                    "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                ))
    })
}

pub fn target(s: String) -> Result<PathBuf, String> {
    checked_target(s, false)
}

pub(super) fn saved_file(s: String) -> Result<PathBuf, String> {
    if s.encode_utf16().count() >= 260 {
        return Err("This path is too long for Explorer selection.".into());
    }
    checked_target(s, true)
}

fn checked_target(s: String, file_only: bool) -> Result<PathBuf, String> {
    if !valid(&s) {
        return Err("Invalid Explorer selection.".into());
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;
        let drive: Vec<u16> = s[..3].encode_utf16().chain([0]).collect();
        // Only fixed local volumes. Do not resolve network drives.
        if unsafe { GetDriveTypeW(drive.as_ptr()) } != 3 {
            return Err("Select an item on a fixed local drive.".into());
        }
    }
    let path = PathBuf::from(s);
    verify_path(&path, file_only)?;
    Ok(path)
}

fn verify_path(path: &std::path::Path, file_only: bool) -> Result<(), String> {
    for part in path.ancestors().collect::<Vec<_>>().into_iter().rev() {
        let meta = std::fs::symlink_metadata(part).map_err(|e| match e.kind() {
            std::io::ErrorKind::NotFound => {
                "The item is missing. It may have been moved or quarantined.".to_string()
            }
            _ => e.to_string(),
        })?;
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if meta.file_attributes() & 0x400 != 0 {
                return Err("Explorer actions do not support reparse points.".into());
            }
        }
        if file_only && part == path && !meta.is_file() {
            return Err("The saved path no longer points to a regular file.".into());
        }
        if !(meta.is_file() || meta.is_dir()) {
            return Err("Select a regular file or folder.".into());
        }
    }
    Ok(())
}

pub fn command(exe: &str) -> String {
    format!(r#""{exe}" --scan "%1""#)
}

#[cfg(test)]
#[path = "../../tests/suite/explorer.rs"]
mod tests;
