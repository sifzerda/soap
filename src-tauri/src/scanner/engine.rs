use std::{
    fs,
    path::PathBuf,
    sync::atomic::{AtomicU8, Ordering},
    time::{Duration, Instant},
};

use tauri::ipc::Channel;

use super::models::ScanProgress;

const UPDATE_INTERVAL: Duration = Duration::from_millis(150);

#[cfg(target_os = "windows")]
fn is_reparse_point(metadata: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;

    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;

    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(target_os = "windows"))]
fn is_reparse_point(metadata: &fs::Metadata) -> bool {
    metadata.file_type().is_symlink()
}

pub fn scan(
    targets: Vec<PathBuf>,
    state: &AtomicU8,
    channel: Channel<ScanProgress>,
) -> Result<ScanProgress, String> {
    let start = Instant::now();
    let mut last_update = Instant::now();

    let mut progress = ScanProgress::default();
    let mut pending = targets;

    'scan: while let Some(directory) = pending.pop() {
        if state.load(Ordering::Acquire) == 2 {
            progress.cancelled = true;
            break;
        }

        let metadata = match fs::symlink_metadata(&directory) {
            Ok(metadata) => metadata,
            Err(_) => {
                progress.errors += 1;
                continue;
            }
        };

        if is_reparse_point(&metadata) {
            progress.skipped += 1;
            continue;
        }

        let entries = match fs::read_dir(&directory) {
            Ok(entries) => entries,
            Err(_) => {
                progress.errors += 1;
                continue;
            }
        };

        progress.directories += 1;

        for entry in entries {
            if state.load(Ordering::Acquire) == 2 {
                progress.cancelled = true;
                break 'scan;
            }

            let entry = match entry {
                Ok(entry) => entry,
                Err(_) => {
                    progress.errors += 1;
                    continue;
                }
            };

            let metadata = match entry.metadata() {
                Ok(metadata) => metadata,
                Err(_) => {
                    progress.errors += 1;
                    continue;
                }
            };

            if is_reparse_point(&metadata) {
                progress.skipped += 1;
                continue;
            }

            if metadata.is_dir() {
                pending.push(entry.path());
            } else if metadata.is_file() {
                progress.files += 1;
            }

            if last_update.elapsed() >= UPDATE_INTERVAL {
                progress.current_file = entry.path().to_string_lossy().into_owned();
                progress.elapsed_ms = start.elapsed().as_millis() as u64;

                channel.send(progress.clone())
                    .map_err(|error| error.to_string())?;

                last_update = Instant::now();
            }
        }
    }

    progress.elapsed_ms = start.elapsed().as_millis() as u64;
    progress.current_file.clear();

    Ok(progress)
}