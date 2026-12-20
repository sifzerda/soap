use serde::{Serialize, Serializer};
use thiserror::Error;

pub type AppResult<T> = Result<T, AppError>;

#[derive(Debug, Error)]
pub enum AppError {
    #[error(transparent)]
    Io(#[from] std::io::Error),
    #[error(transparent)]
    Database(#[from] rusqlite::Error),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    Runtime(#[from] tauri::Error),
    #[error("{0}")]
    Busy(&'static str),
    #[error("{0}")]
    Invalid(&'static str),
    #[error("{0}")]
    Scanner(String),
    #[error("{0}")]
    ClamAv(String),
    #[error("{0}")]
    Rules(String),
    #[error("User profile unavailable.")]
    NoProfile,
}

// The frontend expects a plain string when invoke rejects.
impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

pub async fn blocking<T: Send + 'static>(
    task: impl FnOnce() -> AppResult<T> + Send + 'static,
) -> AppResult<T> {
    tauri::async_runtime::spawn_blocking(task).await?
}

pub fn maintenance(message: &'static str) -> AppResult<std::sync::MutexGuard<'static, ()>> {
    crate::MAINTENANCE
        .try_lock()
        .map_err(|_| AppError::Busy(message))
}

#[cfg(test)]
#[path = "../tests/suite/errors.rs"]
mod tests;
