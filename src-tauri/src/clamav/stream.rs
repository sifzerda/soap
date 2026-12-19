use std::{
    io::{self, BufRead, BufReader, Read, Write},
    net::TcpStream,
    time::Duration,
};

use super::client;

const SCAN_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_RESPONSE_SIZE: u64 = 8192;

pub const STREAM_LIMIT: u64 = 100 * 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub enum ClamVerdict {
    NoMatch,
    Found(String),
    LimitExceeded(String),
}

pub struct ClamStream {
    stream: TcpStream,
    sent: u64,
}

/* -------------------- RESPONSE PARSING -------------------- */

fn parse_response(response: &str) -> io::Result<ClamVerdict> {
    let response = response.trim_end_matches('\0').trim();

    if response == "stream: OK" {
        return Ok(ClamVerdict::NoMatch);
    }

    if let Some(signature) = response
        .strip_prefix("stream: ")
        .and_then(|value| value.strip_suffix(" FOUND"))
    {
        if signature.starts_with("Heuristics.Limits.Exceeded") {
            return Ok(ClamVerdict::LimitExceeded(signature.to_string()));
        }

        if !signature.is_empty() {
            return Ok(ClamVerdict::Found(signature.to_string()));
        }
    }

    if response.contains("size limit exceeded") {
        return Ok(ClamVerdict::LimitExceeded(response.to_string()));
    }

    Err(io::Error::other(format!(
        "Unexpected ClamAV response: {response}"
    )))
}

/* -------------------- STREAM INITIALISATION -------------------- */

impl ClamStream {
    pub fn new() -> io::Result<Self> {
        let mut stream = client::connect()?;

        stream.set_read_timeout(Some(SCAN_TIMEOUT))?;
        stream.set_write_timeout(Some(Duration::from_secs(10)))?;
        stream.set_nodelay(true)?;

        stream.write_all(b"zINSTREAM\0")?;

        Ok(Self {
            stream,
            sent: 0,
        })
    }

    /* -------------------- SEND CHUNK -------------------- */

    pub fn send_chunk(&mut self, data: &[u8]) -> io::Result<()> {
        if data.is_empty() {
            return Ok(());
        }

        let length = u32::try_from(data.len())
            .map_err(|_| io::Error::other("ClamAV chunk is too large."))?;

        if self.sent.saturating_add(data.len() as u64) > STREAM_LIMIT {
            return Err(io::Error::other("ClamAV stream limit exceeded."));
        }

        self.stream.write_all(&length.to_be_bytes())?;
        self.stream.write_all(data)?;

        self.sent += data.len() as u64;

        Ok(())
    }

    /* -------------------- FINALISE SCAN -------------------- */

    pub fn finish(mut self) -> io::Result<ClamVerdict> {
        self.stream.write_all(&0_u32.to_be_bytes())?;
        self.stream.flush()?;

        let mut reader = BufReader::new(self.stream).take(MAX_RESPONSE_SIZE);

        let mut response = Vec::new();

        reader.read_until(0, &mut response)?;

        if response.last() != Some(&0) {
            return Err(io::Error::other("Incomplete ClamAV response."));
        }

        let response = String::from_utf8(response)
            .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))?;

        parse_response(&response)
    }
}

/* -------------------- TESTS -------------------- */

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_no_match() {
        assert_eq!(
            parse_response("stream: OK\0").unwrap(),
            ClamVerdict::NoMatch
        );
    }

    #[test]
    fn recognises_detection() {
        assert_eq!(
            parse_response("stream: Example.Signature FOUND\0").unwrap(),
            ClamVerdict::Found("Example.Signature".to_string())
        );
    }

    #[test]
    fn recognises_scan_limits() {
        assert!(matches!(
            parse_response("stream: Heuristics.Limits.Exceeded.MaxFileSize FOUND\0"),
            Ok(ClamVerdict::LimitExceeded(_))
        ));
    }

    #[test]
    fn rejects_invalid_response() {
        assert!(parse_response("Unexpected response").is_err());
    }

    #[test]
    fn rejects_engine_error() {
        assert!(parse_response("stream: Unable to scan ERROR\0").is_err());
    }
}