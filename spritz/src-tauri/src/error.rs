use serde::{Serialize, Serializer};
use thiserror::Error;

pub type AppResult<T> = Result<T, AppError>;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("{0}")]
    Busy(&'static str),
    #[error(transparent)]
    Io(#[from] std::io::Error),
    #[error(transparent)]
    Runtime(#[from] tauri::Error),
    #[error("{0}")]
    Invalid(&'static str),
    #[error("User profile unavailable.")]
    NoProfile,
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

pub async fn blocking<T: Send + 'static>(
    task: impl FnOnce() -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    tauri::async_runtime::spawn_blocking(task).await.map_err(AppError::Runtime)?
}

static MAINTENANCE: std::sync::Mutex<()> = std::sync::Mutex::new(());
pub fn maintenance(message: &'static str) -> AppResult<std::sync::MutexGuard<'static, ()>> {
    MAINTENANCE.try_lock().map_err(|_| AppError::Busy(message))
}
