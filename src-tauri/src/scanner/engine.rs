use crate::detection::{
    hasher::{BUFFER_SIZE, HashResult, hash_file},
    inspect_file,
    models::DetectionStats,
};

use crate::clamav::client;

use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::{
        Mutex,
        atomic::{AtomicBool, AtomicU8, Ordering},
        mpsc,
    },
    thread,
    time::{Duration, Instant},
};

use tauri::ipc::Channel;

use super::{
    CANCELLED, PAUSED,
    models::{PerformanceMode, ScanError, ScanProgress},
};

const UPDATE_INTERVAL: Duration = Duration::from_millis(300);
const MAX_ERROR_DETAILS: usize = 100;
const PAUSE_INTERVAL: Duration = Duration::from_millis(100);

/* -------------------- REPARSE POINTS -------------------- */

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

/* -------------------- ERROR REPORTING -------------------- */

fn record_error(progress: &mut ScanProgress, path: &Path, error: io::Error) {
    progress.errors += 1;

    if progress.error_details.len() < MAX_ERROR_DETAILS {
        progress.error_details.push(ScanError {
            path: path.to_string_lossy().into_owned(),
            message: error.to_string(),
        });
    }
}

/* -------------------- PERFORMANCE -------------------- */

fn throttle(mode: &PerformanceMode, processed: u64) {
    match mode {
        PerformanceMode::Low if processed % 100 == 0 => {
            thread::sleep(Duration::from_millis(10));
        }

        PerformanceMode::Balanced if processed % 500 == 0 => {
            thread::sleep(Duration::from_millis(2));
        }

        _ => {}
    }
}

/* -------------------- SCAN CONTROL -------------------- */

fn check_control(state: &AtomicU8, paused_time: &mut Duration) -> bool {
    if state.load(Ordering::Acquire) == PAUSED {
        let pause_start = Instant::now();

        while state.load(Ordering::Acquire) == PAUSED {
            thread::sleep(PAUSE_INTERVAL);
        }

        *paused_time += pause_start.elapsed();
    }

    state.load(Ordering::Acquire) != CANCELLED
}

/* -------------------- STATISTICS -------------------- */

fn update_statistics(progress: &mut ScanProgress, start: Instant, paused_time: Duration) {
    let elapsed = start.elapsed().saturating_sub(paused_time);
    let seconds = elapsed.as_secs_f64();

    progress.elapsed_ms = elapsed.as_millis() as u64;

    progress.files_per_second = if seconds > 0.0 {
        (progress.files as f64 / seconds).round()
    } else {
        0.0
    };
}

/* -------------------- PROGRESS UPDATES -------------------- */

fn send_progress(progress: &ScanProgress, channel: &Channel<ScanProgress>) -> Result<(), String> {
    let snapshot = ScanProgress {
        files: progress.files,
        directories: progress.directories,
        skipped: progress.skipped,
        errors: progress.errors,
        total_bytes: progress.total_bytes,
        files_per_second: progress.files_per_second,
        current_file: progress.current_file.clone(),
        elapsed_ms: progress.elapsed_ms,
        cancelled: progress.cancelled,
        error_details: Vec::new(),

        detection: DetectionStats {
            hashed: progress.detection.hashed,
            bytes_hashed: progress.detection.bytes_hashed,
            oversized: progress.detection.oversized,
            hash_errors: progress.detection.hash_errors,
            malware_count: progress.detection.malware_count,
            test_count: progress.detection.test_count,
            detections: Vec::new(),
            clamav: progress.detection.clamav.clone(),
            yara: progress.detection.yara.clone(),
        },
    };

    channel.send(snapshot).map_err(|error| error.to_string())
}

/* -------------------- FILESYSTEM SCANNER -------------------- */

pub fn scan(
    targets: Vec<PathBuf>,
    state: &AtomicU8,
    channel: Channel<ScanProgress>,
    performance: PerformanceMode,
    max_file_size_mb: u64,
    enable_clamav: bool,
    yara_source: Option<String>,
) -> Result<ScanProgress, String> {
    let start = Instant::now();

    let mut last_update = Instant::now();
    let mut paused_time = Duration::ZERO;
    let mut progress = ScanProgress::default();
    let mut pending = targets;
    let mut processed = 0_u64;
    let workers = match performance {
        PerformanceMode::Low => 1,
        PerformanceMode::Balanced => 2,
        PerformanceMode::High => 4,
    };
    let max_bytes = max_file_size_mb.clamp(1, 1024) * 1024 * 1024;

    /* -------------------- CLAMAV INITIALISATION -------------------- */

    progress.detection.clamav.enabled = enable_clamav;

    if enable_clamav {
        match client::ping().and_then(|_| client::version()) {
            Ok(_) => {
                progress.detection.clamav.available = true;
            }

            Err(error) => {
                progress.detection.clamav.available = false;
                progress.detection.clamav.last_error = Some(error.to_string());
            }
        }
    }

    let rules = if let Some(source) = yara_source {
        let (rules, stats) = crate::detection::yara::compile(&source)?;
        progress.detection.yara = stats;
        Some(rules)
    } else {
        None
    };
    let rules = rules.as_ref();
    send_progress(&progress, &channel)?;
    let enabled = AtomicBool::new(progress.detection.clamav.available);
    let abort = AtomicBool::new(false);
    let (dispatch, queue) = mpsc::channel::<(PathBuf, u64)>();
    let queue = Mutex::new(queue);
    thread::scope(|scope| -> Result<(), String> {
        let (completed, results) = mpsc::channel::<(PathBuf, io::Result<HashResult>)>();
        let queue = &queue;
        let abort = &abort;
        let enabled = &enabled;
        for _ in 0..workers {
            let completed = completed.clone();
            scope.spawn(move || {
                let mut buffer = vec![0u8; BUFFER_SIZE];
                let mut session = None;
                let mut worker = crate::detection::yara::Worker::new(rules);
                let running = || {
                    while state.load(Ordering::Acquire) == PAUSED && !abort.load(Ordering::Acquire)
                    {
                        thread::sleep(Duration::from_millis(40));
                    }
                    !abort.load(Ordering::Acquire) && state.load(Ordering::Acquire) != CANCELLED
                };
                loop {
                    let job = queue.lock().unwrap().recv();
                    let Ok((path, expected)) = job else { break };
                    let outcome = if !running() {
                        Ok(HashResult::Cancelled)
                    } else {
                        hash_file(
                            &path,
                            &mut buffer,
                            max_bytes,
                            enabled.load(Ordering::Acquire),
                            &mut worker,
                            &mut session,
                            running,
                        )
                    };
                    let outcome = match outcome {
                        Ok(HashResult::Completed { bytes, .. }) if bytes != expected => {
                            Err(io::Error::other("File size changed while queued."))
                        }
                        other => other,
                    };
                    if completed.send((path, outcome)).is_err() {
                        break;
                    }
                }
                if let Some(socket) = session {
                    socket.close();
                }
            });
        }
        drop(completed);
        // Each dispatched job holds a slot until its outcome is aggregated.
        let mut pending_jobs = 0usize;
        let mut streak = 0;
        let mut collect = |progress: &mut ScanProgress,
                           paused_time: &mut Duration,
                           inflight: &mut usize,
                           threshold: usize,
                           last: &mut Instant|
         -> Result<(), String> {
            while *inflight >= threshold {
                check_control(state, paused_time);
                let (path, result) = match results.recv_timeout(Duration::from_millis(100)) {
                    Ok(pair) => pair,
                    Err(mpsc::RecvTimeoutError::Timeout) => {
                        if last.elapsed() >= UPDATE_INTERVAL {
                            update_statistics(progress, start, *paused_time);
                            send_progress(progress, &channel)?;
                            *last = Instant::now();
                        }
                        continue;
                    }
                    Err(_) => return Err("File worker stopped unexpectedly.".into()),
                };
                *inflight -= 1;
                match result {
                    Ok(HashResult::Completed {
                        hash,
                        bytes,
                        clamav,
                        yara,
                    }) => {
                        let stats = &mut progress.detection;
                        let errors = stats.clamav.errors;
                        let scans = stats.clamav.scanned;
                        let prior = (
                            stats.detections.len(),
                            stats.malware_count,
                            stats.test_count,
                        );
                        let saved_hash = match &yara {
                            crate::detection::yara::Verdict::Checked(names)
                                if !names.is_empty() =>
                            {
                                hash.clone()
                            }
                            _ => String::new(),
                        };
                        inspect_file(&path, hash, bytes, clamav, stats);
                        crate::detection::yara::merge(&path, saved_hash, bytes, yara, prior, stats);
                        if stats.clamav.errors > errors {
                            streak += 1;
                            if streak >= 3 && enabled.swap(false, Ordering::AcqRel) {
                                stats.clamav.available = false;
                                let reason = stats.clamav.last_error.take().unwrap_or_default();
                                stats.clamav.last_error =
                                    Some(format!("ClamAV stopped after three errors. {reason}"));
                            }
                        } else if stats.clamav.scanned > scans {
                            streak = 0;
                        }
                    }
                    Ok(HashResult::Cancelled) => progress.cancelled = true,
                    Ok(HashResult::Oversized) => progress.detection.oversized += 1,
                    Err(error) => {
                        progress.detection.hash_errors += 1;
                        record_error(progress, &path, error);
                    }
                }
            }
            Ok(())
        };
        macro_rules! submit {
            ($path:expr, $meta:expr) => {{
                let path = $path;
                let metadata = $meta;
                progress.files += 1;
                progress.total_bytes = progress.total_bytes.saturating_add(metadata.len());

                if pending_jobs == 0 || last_update.elapsed() >= UPDATE_INTERVAL {
                    progress.current_file = path.to_string_lossy().into_owned();
                }

                if metadata.len() > max_bytes {
                    progress.detection.oversized += 1;
                } else {
                    dispatch
                        .send((path, metadata.len()))
                        .map_err(|_| "File workers unavailable.".to_string())?;
                    pending_jobs += 1;
                    collect(
                        &mut progress,
                        &mut paused_time,
                        &mut pending_jobs,
                        workers * 4,
                        &mut last_update,
                    )?;
                }
            }};
        }
        let work = (|| -> Result<(), String> {
            'scan: while let Some(directory) = pending.pop() {
                if !check_control(state, &mut paused_time) {
                    progress.cancelled = true;
                    break;
                }

                let metadata = match fs::symlink_metadata(&directory) {
                    Ok(metadata) => metadata,

                    Err(error) => {
                        record_error(&mut progress, &directory, error);
                        continue;
                    }
                };

                if is_reparse_point(&metadata) {
                    progress.skipped += 1;
                    continue;
                }

                if metadata.is_file() {
                    submit!(directory, metadata);
                    continue;
                }
                let entries = match fs::read_dir(&directory) {
                    Ok(entries) => entries,

                    Err(error) => {
                        record_error(&mut progress, &directory, error);
                        continue;
                    }
                };

                progress.directories += 1;

                for entry in entries {
                    if !check_control(state, &mut paused_time) {
                        progress.cancelled = true;
                        break 'scan;
                    }

                    processed += 1;

                    throttle(&performance, processed);

                    let entry = match entry {
                        Ok(entry) => entry,

                        Err(error) => {
                            record_error(&mut progress, &directory, error);
                            continue;
                        }
                    };

                    let metadata = match entry.metadata() {
                        Ok(metadata) => metadata,

                        Err(error) => {
                            record_error(&mut progress, &entry.path(), error);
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
                        submit!(entry.path(), metadata);
                    }
                    if last_update.elapsed() >= UPDATE_INTERVAL {
                        progress.current_file = entry.path().to_string_lossy().into_owned();

                        update_statistics(&mut progress, start, paused_time);

                        send_progress(&progress, &channel)?;

                        last_update = Instant::now();
                    }
                }
            }

            drop(dispatch);
            collect(
                &mut progress,
                &mut paused_time,
                &mut pending_jobs,
                1,
                &mut last_update,
            )
        })();
        if work.is_err() {
            abort.store(true, Ordering::Release);
        }
        work
    })?;
    if state.load(Ordering::Acquire) == CANCELLED {
        progress.cancelled = true;
    }

    update_statistics(&mut progress, start, paused_time);

    progress.current_file.clear();

    Ok(progress)
}

#[cfg(test)]
#[path = "../../tests/suite/single_file.rs"]
mod single_file;
