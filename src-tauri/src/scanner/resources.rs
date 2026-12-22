use super::models::PerformanceMode;
use serde::Serialize;
use std::time::{Duration, Instant};

#[derive(Clone, Copy, Default, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Resources {
    pub mode: &'static str,
    pub worker_limit: usize,
    pub ceiling: usize,
    pub cpu: Option<u8>,
    pub memory: Option<u8>,
    pub adjustments: u32,
    pub reason: &'static str,
}

#[derive(Clone, Copy)]
struct Times {
    idle: u64,
    kernel: u64,
    user: u64,
}

fn busy_percent(before: Times, now: Times) -> Option<u8> {
    // Windows includes idle time in kernel time.
    let total = now.kernel.checked_sub(before.kernel)?
        .checked_add(now.user.checked_sub(before.user)?)?;
    let active = total.checked_sub(now.idle.checked_sub(before.idle)?)?;
    if total == 0 { return None; }
    Some(((u128::from(active) * 100 + u128::from(total / 2)) / u128::from(total)) as u8)
}

#[cfg(windows)]
fn sample() -> (Option<Times>, Option<u8>) {
    use windows_sys::Win32::{
        Foundation::FILETIME,
        System::{
            SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX},
            Threading::GetSystemTimes,
        },
    };
    fn ticks(t: FILETIME) -> u64 {
        (u64::from(t.dwHighDateTime) << 32) | u64::from(t.dwLowDateTime)
    }
    let blank = || FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
    let (mut idle, mut kernel, mut user) = (blank(), blank(), blank());
    // SAFETY: all output pointers are distinct and valid throughout each call.
    let ok = unsafe { GetSystemTimes(&mut idle, &mut kernel, &mut user) };
    let cpu = (ok != 0).then(|| Times { idle: ticks(idle), kernel: ticks(kernel), user: ticks(user) });
    // SAFETY: MEMORYSTATUSEX has only integer fields. The API requires dwLength.
    let mut memory: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    memory.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    let ok = unsafe { GlobalMemoryStatusEx(&mut memory) };
    (cpu, (ok != 0 && memory.dwMemoryLoad <= 100).then_some(memory.dwMemoryLoad as u8))
}

#[cfg(not(windows))]
fn sample() -> (Option<Times>, Option<u8>) { (None, None) }

pub(super) struct Controller {
    pub stats: Resources,
    pub adaptive: bool,
    previous: Option<Times>,
    sampled: Instant,
    headroom: u8,
}

impl Controller {
    pub fn new(mode: &PerformanceMode, single: bool) -> Self {
        let available = std::thread::available_parallelism().map_or(2, |n| n.get());
        let (times, memory) = sample();
        Self::start(mode, single, available, times, memory)
    }

    fn start(mode: &PerformanceMode, single: bool, cpus: usize, times: Option<Times>, memory: Option<u8>) -> Self {
        let (name, cap) = match mode {
            PerformanceMode::Low => ("Low", 1),
            PerformanceMode::Balanced => ("Balanced", 2),
            PerformanceMode::High => ("High", 4),
            PerformanceMode::Adaptive => ("Adaptive", cpus.clamp(1, 4)),
        };
        let adaptive = matches!(mode, PerformanceMode::Adaptive);
        let ceiling = if single { 1 } else { cap };
        let mut result = Self {
            stats: Resources { mode: name, worker_limit: ceiling, ceiling, memory,
                reason: if single { "Single file" } else { "Fixed limit" }, ..Resources::default() },
            adaptive, previous: times, sampled: Instant::now(), headroom: 0,
        };
        if adaptive && ceiling > 1 {
            result.stats.worker_limit = if memory.is_some_and(|m| m >= 85) { 1 } else { 2 };
            result.stats.reason = if result.stats.worker_limit == 1 { "Memory pressure" } else { "Sampling load" };
        }
        result
    }

    pub fn refresh(&mut self) {
        if self.sampled.elapsed() < Duration::from_secs(1) { return; }
        let (next, memory) = sample();
        let cpu = self.previous.zip(next).and_then(|(a,b)| busy_percent(a,b));
        self.previous = next;
        self.sampled = Instant::now();
        self.adjust(cpu, memory);
    }

    pub fn resumed(&mut self) {
        self.previous = sample().0;
        self.stats.cpu = None;
        self.sampled = Instant::now();
        self.headroom = 0;
    }

    fn adjust(&mut self, cpu: Option<u8>, memory: Option<u8>) {
        let s = &mut self.stats;
        s.cpu = cpu;
        s.memory = memory;
        if !self.adaptive || s.ceiling == 1 { return; }
        let old = s.worker_limit;
        let (target, reason) = match (cpu, memory) {
            (_, Some(85..)) => (1, "Memory pressure"),
            (Some(90..), _) => (1, "High CPU load"),
            (Some(75..), _) | (_, Some(78..)) => (old.saturating_sub(1).max(1), "Reducing load"),
            (Some(0..=55), Some(0..=69)) => {
                self.headroom += 1;
                if self.headroom < 3 {
                    s.reason = "Checking headroom";
                    return;
                }
                ((old + 1).min(s.ceiling), "Headroom available")
            }
            (None, _) | (_, None) => (old.min(2), "Partial readings"),
            _ => (old, "Steady load"),
        };
        self.headroom = 0;
        if old != target { s.adjustments = s.adjustments.saturating_add(1); }
        s.worker_limit = target;
        s.reason = reason;
    }
}

#[cfg(test)]
#[path = "../../tests/suite/resources.rs"]
mod tests;
