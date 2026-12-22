use sha2::{Digest, Sha256};

use std::{
    fs::File,
    io::{self, Read, Seek},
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
    Cached { bytes: u64 },
    Completed {
        archive: Option<super::archives::Format>,
        hash: [u8; 32],
        bytes: u64,
        clamav: ClamOutcome,
        yara: super::yara::Verdict,
    },
    Cancelled,
    Oversized,
}

#[allow(clippy::too_many_arguments)]
pub fn hash_file(
    path: &Path,
    buffer: &mut [u8],
    max_bytes: u64,
    enable_clamav: bool,
    yara: &mut super::yara::Worker<'_>,
    session: &mut Option<ClamStream>,
    cache: Option<&super::cache::Cache>,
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

    let candidate = cache.filter(|c| c.clamav == enable_clamav)
        .and_then(|c| c.identity(path, &initial).map(|key| (c, key)));
    if let Some((c, id)) = candidate && let Some(previous) = c.candidate(&id) {
        let mut digest = Sha256::new();
        let mut read = 0u64;
        let mut prefix = [0u8; 8];
        loop {
            if !should_continue() { return Ok(HashResult::Cancelled); }
            let n = file.read(buffer)?;
            if n == 0 { break; }
            if read < 8 {
                let start = read as usize;
                let take = n.min(8 - start);
                prefix[start..start + take].copy_from_slice(&buffer[..take]);
            }
            read += n as u64;
            if read > initial.len() { return Err(io::Error::other("File changed during cache verification.")); }
            digest.update(&buffer[..n]);
        }
        let after = file.metadata()?;
        if read != initial.len() || c.identity(path, &after) != Some(id) {
            return Err(io::Error::other("File changed during cache verification."));
        }
        let actual: [u8; 32] = digest.finalize().into();
        if &actual == previous && super::signatures::lookup(&actual).is_none()
            && super::archives::header(&prefix[..read.min(8) as usize]).is_none()
        {
            yara.skip();
            return Ok(HashResult::Cached { bytes: read });
        }
        // Same file metadata, different content. Run every engine on this handle.
        file.rewind()?;
    }
    yara.begin(initial.len());
    let mut hasher = Sha256::new();
    let mut total = 0_u64;
    let mut prefix = [0u8; 8];

    let mut clamav = ClamOutcome::Disabled;
    let mut stream = if !enable_clamav {
        None
    } else if initial.len() > STREAM_LIMIT {
        clamav = ClamOutcome::Excluded;
        None
    } else {
        match ClamStream::begin(session.take()) {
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

        if total < 8 {
            let pos = total as usize;
            let take = count.min(8 - pos);
            prefix[pos..pos + take].copy_from_slice(&buffer[..take]);
        }
        total = total.saturating_add(count as u64);

        if total > max_bytes {
            return Ok(HashResult::Oversized);
        }

        yara.push(&buffer[..count]);
        hasher.update(&buffer[..count]);
        if let Some(socket) = stream.as_mut()
            && let Err(e) = socket.send_chunk(&buffer[..count])
        {
            clamav = ClamOutcome::Error(e.to_string());
            stream = None;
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
    if let Some(mut socket) = stream {
        clamav = match socket.finish(&mut should_continue) {
            Ok(verdict) => {
                *session = Some(socket);
                ClamOutcome::Verdict(verdict)
            }
            Err(e) if e.kind() == io::ErrorKind::Interrupted => return Ok(HashResult::Cancelled),
            Err(e) => ClamOutcome::Error(e.to_string()),
        };
    }
    if !should_continue() {
        return Ok(HashResult::Cancelled);
    }
    let yara = yara.finish();
    let hash: [u8; 32] = hasher.finalize().into();

    let archive = super::archives::header(&prefix[..total.min(8) as usize]);
    if let Some((c, id)) = candidate {
        let av_ok = if c.clamav {
            matches!(&clamav, ClamOutcome::Verdict(ClamVerdict::NoMatch))
        } else { matches!(&clamav, ClamOutcome::Disabled) };
        let rules_ok = if c.yara {
            matches!(&yara, super::yara::Verdict::Checked(names) if names.is_empty())
        } else { matches!(&yara, super::yara::Verdict::Disabled) };
        if av_ok && rules_ok && archive.is_none() && super::signatures::lookup(&hash).is_none() {
            c.remember(id, hash);
        }
    }
    Ok(HashResult::Completed {
        archive,
        hash,
        bytes: total,
        clamav,
        yara,
    })
}
