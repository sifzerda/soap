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
    resources::Controller,
    models::{PerformanceMode, ScanError, ScanProgress},
};

const UPDATE_INTERVAL: Duration = Duration::from_millis(300);
const MAX_ERROR_DETAILS: usize = 100;
const PAUSE_INTERVAL: Duration = Duration::from_millis(100);

/* -------------------- REPARSE POINTS -------------------- */

#[cfg(target_os = "windows")]
pub(super) fn is_reparse_point(metadata: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;

    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;

    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(target_os = "windows"))]
pub(super) fn is_reparse_point(metadata: &fs::Metadata) -> bool {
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
        PerformanceMode::Low if processed.is_multiple_of(100) => {
            thread::sleep(Duration::from_millis(10));
        }

        PerformanceMode::Balanced if processed.is_multiple_of(500) => {
            thread::sleep(Duration::from_millis(2));
        }

        _ => {}
    }
}

/* -------------------- SCAN CONTROL -------------------- */

fn check_control(state: &AtomicU8, paused_time: &mut Duration) -> bool {
    let status = state.load(Ordering::Acquire);
    if status != PAUSED {
        return status != CANCELLED;
    }
    let pause_start = Instant::now();

    while state.load(Ordering::Acquire) == PAUSED {
        thread::sleep(PAUSE_INTERVAL);
    }

    *paused_time += pause_start.elapsed();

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
        resources: progress.resources,
        files: progress.files,
        directories: progress.directories,
        skipped: progress.skipped,
        excluded_files: progress.excluded_files,
        excluded_folders: progress.excluded_folders,
        errors: progress.errors,
        total_bytes: progress.total_bytes,
        files_per_second: progress.files_per_second,
        current_file: progress.current_file.clone(),
        elapsed_ms: progress.elapsed_ms,
        cancelled: progress.cancelled,
        error_details: Vec::new(),

        detection: DetectionStats {
            cache: progress.detection.cache.clone(),
            archives: progress.detection.archives.snapshot(),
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

type Job = (PathBuf, u64);
type Completed = (PathBuf, io::Result<HashResult>);

// Only the coordinator updates counts and emits snapshots. Workers own their
// read buffers, ClamAV sessions and YARA-X scanners for the entire scan.
struct Coordinator<'a> {
    controller: Controller,
    state: &'a AtomicU8,
    enabled: &'a AtomicBool,
    progress: ScanProgress,
    channel: Channel<ScanProgress>,
    start: Instant,
    last_update: Instant,
    paused: Duration,
    max_bytes: u64,
    results: mpsc::Receiver<Completed>,
    dispatch: mpsc::Sender<Job>,
    capacity: usize,
    inflight: usize,
    streak: u32,
}

impl Coordinator<'_> {
    fn running(&mut self) -> bool {
        let before = self.paused;
        if !check_control(self.state, &mut self.paused) {
            self.progress.cancelled = true;
        }
        if before != self.paused { self.controller.resumed(); }
        !self.progress.cancelled
    }

    fn publish(&mut self) -> Result<(), String> {
        self.controller.refresh();
        self.progress.resources = self.controller.stats;
        update_statistics(&mut self.progress, self.start, self.paused);
        send_progress(&self.progress, &self.channel)?;
        self.last_update = Instant::now();
        Ok(())
    }

    fn submit(&mut self, path: PathBuf, size: u64) -> Result<(), String> {
        let due = self.last_update.elapsed() >= UPDATE_INTERVAL;
        if due || (self.inflight == 0 && size <= self.max_bytes) {
            path.to_string_lossy().as_ref().clone_into(&mut self.progress.current_file);
        }
        if due {
            self.publish()?;
        }
        // In adaptive mode limit outstanding work before submitting the next file.
        // Downshifts drain older work without cancelling or replaying it.
        if self.controller.adaptive && size <= self.max_bytes {
            while self.inflight >= self.controller.stats.worker_limit {
                self.collect_one()?;
                if !self.running() { return Ok(()); }
            }
        }
        self.progress.files += 1;
        self.progress.total_bytes = self.progress.total_bytes.saturating_add(size);
        if size > self.max_bytes {
            self.progress.detection.archives.skipped(&path, "Above the Soap file size limit.");
            self.progress.detection.oversized += 1;
            return Ok(());
        }
        self.dispatch
            .send((path, size))
            .map_err(|_| "File workers unavailable.")?;
        self.inflight += 1;
        if self.inflight >= self.capacity {
            // Drain half the queue to amortize switching between traversal and collection.
            for _ in 0..self.capacity / 2 {
                self.collect_one()?;
            }
        }
        Ok(())
    }

    fn collect_one(&mut self) -> Result<(), String> {
        loop {
            self.running();
            match self.results.recv_timeout(PAUSE_INTERVAL) {
                Ok((path, result)) => {
                    self.inflight -= 1;
                    self.record(path, result);
                    return Ok(());
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    if self.last_update.elapsed() >= UPDATE_INTERVAL {
                        self.publish()?;
                    }
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    return Err("File worker stopped unexpectedly.".into());
                }
            }
        }
    }

    fn record(&mut self, path: PathBuf, result: io::Result<HashResult>) {
        match result {
            Ok(HashResult::Completed {
                archive,
                hash,
                bytes,
                clamav,
                yara,
            }) => {
                let stats = &mut self.progress.detection;
                let errors = stats.clamav.errors;
                let scans = stats.clamav.scanned;
                stats.archives.observe(&path, archive, &clamav);
                inspect_file(&path, hash, bytes, clamav, yara, stats);
                if stats.clamav.errors > errors {
                    self.streak += 1;
                    if self.streak >= 3 && self.enabled.swap(false, Ordering::AcqRel) {
                        stats.clamav.available = false;
                        let reason = stats.clamav.last_error.take().unwrap_or_default();
                        stats.clamav.last_error =
                            Some(format!("ClamAV stopped after three errors. {reason}"));
                    }
                } else if stats.clamav.scanned > scans {
                    self.streak = 0;
                }
            }
            Ok(HashResult::Cached { bytes }) => {
                let stats = &mut self.progress.detection;
                stats.hashed += 1;
                stats.bytes_hashed += bytes;
                stats.cache.hits += 1;
                stats.cache.bytes += bytes;
            }
            Ok(HashResult::Cancelled) => self.progress.cancelled = true,
            Ok(HashResult::Oversized) => {
                self.progress.detection.archives.skipped(&path, "Above the Soap file size limit.");
                self.progress.detection.oversized += 1;
            }
            Err(error) => {
                self.progress.detection.archives.skipped(&path, "Could not finish reading the file.");
                self.progress.detection.hash_errors += 1;
                record_error(&mut self.progress, &path, error);
            }
        }
    }

    fn traverse(
        &mut self,
        mut pending: Vec<PathBuf>,
        exclusions: &super::exclusions::Exclusions,
        mode: &PerformanceMode,
    ) -> Result<(), String> {
        let mut processed = 0;
        while let Some(path) = pending.pop() {
            if !self.running() {
                break;
            }
            // Recheck queued directories before entering them. A directory may
            // have become a reparse point since its parent was enumerated.
            let meta = match fs::symlink_metadata(&path) {
                Ok(meta) => meta,
                Err(e) => {
                    record_error(&mut self.progress, &path, e);
                    continue;
                }
            };
            if is_reparse_point(&meta) {
                self.progress.skipped += 1;
                continue;
            }
            if exclusions.under_folder(&path) || (meta.is_file() && exclusions.file(&path)) {
                if meta.is_file() {
                    self.progress.excluded_files += 1;
                } else {
                    self.progress.excluded_folders += 1;
                }
                continue;
            }
            if meta.is_file() {
                self.submit(path, meta.len())?;
                continue;
            }
            let entries = match fs::read_dir(&path) {
                Ok(entries) => entries,
                Err(e) => {
                    record_error(&mut self.progress, &path, e);
                    continue;
                }
            };
            self.progress.directories += 1;
            for entry in entries {
                if !self.running() {
                    return Ok(());
                }
                processed += 1;
                if self.controller.adaptive && self.controller.stats.worker_limit == 1 {
                    throttle(&PerformanceMode::Low, processed);
                } else {
                    throttle(mode, processed);
                }
                let entry = match entry {
                    Ok(entry) => entry,
                    Err(e) => {
                        record_error(&mut self.progress, &path, e);
                        continue;
                    }
                };
                let meta = match entry.metadata() {
                    Ok(meta) => meta,
                    Err(e) => {
                        record_error(&mut self.progress, &entry.path(), e);
                        continue;
                    }
                };
                if is_reparse_point(&meta) {
                    self.progress.skipped += 1;
                } else if meta.is_file() {
                    let child = entry.path();
                    if exclusions.file(&child) {
                        self.progress.excluded_files += 1;
                    } else {
                        self.submit(child, meta.len())?;
                        continue;
                    }
                } else if meta.is_dir() {
                    pending.push(entry.path());
                }
                if self.last_update.elapsed() >= UPDATE_INTERVAL {
                    path.to_string_lossy().as_ref().clone_into(&mut self.progress.current_file);
                    self.publish()?;
                }
            }
        }
        Ok(())
    }
}
/* -------------------- FILESYSTEM SCANNER -------------------- */

#[allow(clippy::too_many_arguments)]
pub(super) fn scan(
    targets: Vec<PathBuf>,
    state: &AtomicU8,
    channel: Channel<ScanProgress>,
    performance: PerformanceMode,
    max_file_size_mb: u64,
    enable_clamav: bool,
    yara_source: Option<String>,
    exclusions: &super::exclusions::Exclusions,
    cache: Option<&crate::detection::cache::Cache>,
) -> Result<ScanProgress, String> {
    let start = Instant::now();
    let mut progress = ScanProgress::default();
    let single = matches!(targets.as_slice(), [target] if target.is_file());
    let controller = Controller::new(&performance, single);
    let workers = controller.stats.ceiling;
    progress.resources = controller.stats;
    let max_bytes = max_file_size_mb.clamp(1, 1024) * 1024 * 1024;
    progress.detection.clamav.enabled = enable_clamav;

    if enable_clamav {
        match client::version() {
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
    let rules = rules.as_deref();
    send_progress(&progress, &channel)?;
    let enabled = AtomicBool::new(progress.detection.clamav.available);
    let abort = AtomicBool::new(false);

    // Each queued, executing or completed job occupies a slot until collected.
    let capacity = workers * 32;
    let (dispatch, queue) = mpsc::channel::<Job>();
    let queue = Mutex::new(queue);
    thread::scope(|scope| {
        let (completed, results) = mpsc::channel::<Completed>();
        let queue = &queue;
        let abort = &abort;
        let enabled = &enabled;
        for _ in 0..workers {
            let completed = completed.clone();
            scope.spawn(move || {
                let mut buffer: Option<Vec<u8>> = None;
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
                            buffer.get_or_insert_with(|| vec![0u8; BUFFER_SIZE]),
                            max_bytes,
                            enabled.load(Ordering::Acquire),
                            &mut worker,
                            &mut session,
                            cache,
                            running,
                        )
                    };
                    let outcome = match outcome {
                        Ok(HashResult::Completed { bytes, .. } | HashResult::Cached { bytes }) if bytes != expected => {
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
        let mut run = Coordinator {
            controller,
            state,
            enabled,
            progress,
            channel,
            start,
            last_update: Instant::now(),
            paused: Duration::ZERO,
            max_bytes,
            results,
            dispatch,
            capacity,
            inflight: 0,
            streak: 0,
        };
        let work: Result<(), String> = (|| {
            run.traverse(targets, exclusions, &performance)?;
            while run.inflight > 0 {
                run.collect_one()?;
            }
            Ok(())
        })();
        if work.is_err() {
            abort.store(true, Ordering::Release);
        }
        work?;
        run.progress.cancelled |= state.load(Ordering::Acquire) == CANCELLED;
        run.controller.refresh();
        run.progress.resources = run.controller.stats;
        update_statistics(&mut run.progress, run.start, run.paused);
        Ok(run.progress)
    })
}
#[cfg(test)]
#[path = "../../tests/suite/single_file.rs"]
mod single_file;

#[cfg(test)]
#[path = "../../tests/suite/scanner.rs"]
mod scanner_tests;
