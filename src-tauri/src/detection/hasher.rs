use sha2::{Digest, Sha256};

use std::{
    fs::File,
    io::{self, Read},
    path::Path,
};

pub const BUFFER_SIZE: usize = 64 * 1024;

use crate::clamav::stream::{ClamStream, ClamVerdict, STREAM_LIMIT};

pub enum ClamOutcome {
    Disabled,
    Excluded,
    Error(String),
    Verdict(ClamVerdict),
}

pub enum HashResult {
    Completed {
        hash: String,
        bytes: u64,
        clamav: ClamOutcome,
    },
    Cancelled,
    Oversized,
}

pub fn hash_file(
    path: &Path,
    buffer: &mut [u8],
    max_bytes: u64,
    enable_clamav: bool,
    mut should_continue: impl FnMut() -> bool,
) -> io::Result<HashResult> {
    let mut file = File::open(path)?;
    let initial = file.metadata()?;

    if !initial.is_file() {
        return Err(io::Error::other("Not a regular file."));
    }

    if initial.len() > max_bytes {
        return Ok(HashResult::Oversized);
    }

    let mut hasher = Sha256::new();
    let mut total = 0_u64;

    let mut clamav = ClamOutcome::Disabled;
    let mut stream = if !enable_clamav {
        None
    } else if initial.len() > STREAM_LIMIT {
        clamav = ClamOutcome::Excluded;
        None
    } else {
        match ClamStream::new() {
            Ok(socket) => Some(socket),
            Err(e) => {
                clamav = ClamOutcome::Error(e.to_string());
                None
            }
        }
    };

    loop {
        if !should_continue() {
            return Ok(HashResult::Cancelled);
        }

        let count = match file.read(buffer) {
            Ok(count) => count,

            Err(error) if error.kind() == io::ErrorKind::Interrupted => {
                continue;
            }

            Err(error) => return Err(error),
        };

        if count == 0 {
            break;
        }

        total = total.saturating_add(count as u64);

        if total > max_bytes {
            return Ok(HashResult::Oversized);
        }

        hasher.update(&buffer[..count]);
        if let Some(socket) = stream.as_mut() {
            if let Err(e) = socket.send_chunk(&buffer[..count]) {
                clamav = ClamOutcome::Error(e.to_string());
                stream = None;
            }
        }
    }

    let final_metadata = file.metadata()?;

    if initial.len() != total
        || final_metadata.len() != total
        || initial.modified().ok() != final_metadata.modified().ok()
    {
        return Err(io::Error::other("File changed during hashing."));
    }

    if !should_continue() {
        return Ok(HashResult::Cancelled);
    }
    if let Some(socket) = stream {
        clamav = match socket.finish() {
            Ok(verdict) => ClamOutcome::Verdict(verdict),
            Err(e) => ClamOutcome::Error(e.to_string()),
        };
    }
    let hash = hex::encode(hasher.finalize());

    Ok(HashResult::Completed {
        hash,
        bytes: total,
        clamav,
    })
}