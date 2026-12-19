use sha2::{Digest, Sha256};

use std::{
    fs::File,
    io::{self, Read},
    path::Path,
};

pub const BUFFER_SIZE: usize = 64 * 1024;

pub enum HashResult {
    Completed {
        hash: String,
        bytes: u64,
    },
    Cancelled,
    Oversized,
}

pub fn hash_file(
    path: &Path,
    buffer: &mut [u8],
    max_bytes: u64,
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
    }

    let final_metadata = file.metadata()?;

    if initial.len() != total
        || final_metadata.len() != total
        || initial.modified().ok() != final_metadata.modified().ok()
    {
        return Err(io::Error::other("File changed during hashing."));
    }

    let hash = hex::encode(hasher.finalize());

    Ok(HashResult::Completed {
        hash,
        bytes: total,
    })
}