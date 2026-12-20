use std::{
    fmt::{self, Write as _},
    fs::{self, OpenOptions},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tracing::{
    Event, Subscriber,
    field::{Field, Visit},
};
use tracing_subscriber::{Layer, layer::Context, prelude::*};

const LIMIT: u64 = 1024 * 1024;
const ACTIVE: &str = "soap.log";
const BACKUP: &str = "soap.previous.log";

pub fn init(directory: PathBuf) {
    let subscriber = tracing_subscriber::registry().with(LocalLog(Mutex::new(directory)));
    if tracing::subscriber::set_global_default(subscriber).is_ok() {
        tracing::info!(name: "startup", target: "soap", "");
    }
}

// Only static event names and numeric/boolean fields reach disk.
// Ignore messages, paths, error text, debug representations and span fields.
struct Record(String);
impl Visit for Record {
    fn record_debug(&mut self, _: &Field, _: &dyn fmt::Debug) {}
    fn record_u64(&mut self, field: &Field, value: u64) {
        let _ = write!(self.0, " {}={value}", field.name());
    }
    fn record_bool(&mut self, field: &Field, value: bool) {
        let _ = write!(self.0, " {}={value}", field.name());
    }
}

struct LocalLog(Mutex<PathBuf>);
impl<S: Subscriber> Layer<S> for LocalLog {
    fn enabled(&self, meta: &tracing::Metadata<'_>, _: Context<'_, S>) -> bool {
        meta.is_event() && meta.target() == "soap"
    }
    fn on_event(&self, event: &Event<'_>, _: Context<'_, S>) {
        let meta = event.metadata();
        let time = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis();
        let mut row = Record(format!("{time} {} {}", meta.level(), meta.name()));
        event.record(&mut row);
        row.0.push('\n');
        // Diagnostic failures must never interrupt scanning or trigger recursive events.
        if let Ok(dir) = self.0.lock() {
            let _ = append(&dir, row.0.as_bytes(), LIMIT);
        }
    }
}

fn append(dir: &Path, data: &[u8], limit: u64) -> io::Result<()> {
    if data.len() as u64 > limit {
        return Ok(());
    }
    fs::create_dir_all(dir)?;
    let active = dir.join(ACTIVE);
    match active.symlink_metadata() {
        Ok(meta) if !meta.is_file() => return Ok(()),
        Ok(meta) if meta.len() > limit - data.len() as u64 => {
            fs::rename(&active, dir.join(BACKUP))?;
        }
        Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
        _ => {}
    }
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(active)?
        .write_all(data)
}

#[cfg(test)]
#[path = "../tests/suite/diagnostics.rs"]
mod tests;
