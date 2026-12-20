use std::path::PathBuf;

use super::models::ScanType;

pub fn get_targets(scan_type: ScanType, custom_path: Option<String>) -> Result<Vec<PathBuf>, String> {
    let targets = match scan_type {
        ScanType::Quick => quick_targets(),
        ScanType::Full => full_targets(),

        ScanType::Custom => {
            let path = custom_path
                .filter(|path| !path.trim().is_empty())
                .ok_or("Select a folder before starting a custom scan.")?;

            let path = PathBuf::from(path);

            if !path.is_absolute() || path.components().any(|part| part == std::path::Component::ParentDir) {
                return Err("The selected folder is unavailable.".into());
            }

            for part in path.ancestors() {
                let metadata = std::fs::symlink_metadata(part)
                    .map_err(|_| "The selected folder is unavailable.")?;
                if !metadata.is_dir() || super::engine::is_reparse_point(&metadata) {
                    return Err("Choose a regular folder without links or junctions.".into());
                }
            }
            vec![path]
        }
    };

    if targets.is_empty() {
        return Err("No available scan targets were found.".into());
    }

    Ok(targets)
}

fn quick_targets() -> Vec<PathBuf> {
    let mut targets = Vec::new();

    if let Some(downloads) = dirs::download_dir() {
        targets.push(downloads);
    }

    if let Some(desktop) = dirs::desktop_dir() {
        targets.push(desktop);
    }

    if let Some(appdata) = dirs::data_dir() {
        targets.push(appdata.join(
            r"Microsoft\Windows\Start Menu\Programs\Startup"
        ));
    }

    targets.push(std::env::temp_dir());

    if let Some(program_data) = std::env::var_os("ProgramData") {
        targets.push(PathBuf::from(program_data).join(
            r"Microsoft\Windows\Start Menu\Programs\Startup"
        ));
    }

    targets.sort();
    targets.dedup();

    targets
}

#[cfg(target_os = "windows")]
fn full_targets() -> Vec<PathBuf> {
    use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;

    const DRIVE_FIXED: u32 = 3;

    let mut drives = Vec::new();

    for letter in b'A'..=b'Z' {
        let root = format!("{}:\\", letter as char);
        let wide: Vec<u16> = root.encode_utf16().chain(Some(0)).collect();

        // The UTF-16 buffer remains valid and null-terminated during this call.
        let drive_type = unsafe { GetDriveTypeW(wide.as_ptr()) };

        if drive_type == DRIVE_FIXED {
            drives.push(PathBuf::from(root));
        }
    }

    drives
}

#[cfg(not(target_os = "windows"))]
fn full_targets() -> Vec<PathBuf> {
    Vec::new()
}
#[cfg(test)]
#[path = "../../tests/suite/custom_targets.rs"]
mod tests;
