use std::{
    io::{self, BufRead, BufReader, Write},
    net::TcpStream,
    time::{Duration, Instant},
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
    Encrypted(String),
}

pub struct ClamStream {
    stream: BufReader<TcpStream>,
    id: u64,
    reply: Vec<u8>,
    last: Instant,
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

        if let Some(kind) = signature.strip_prefix("Heuristics.Encrypted.")
            && ["zip", "rar", "7zip", "7z", "archive"].iter().any(|k| kind.eq_ignore_ascii_case(k))
        {
            return Ok(ClamVerdict::Encrypted(signature.to_owned()));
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
    fn open(mut socket: TcpStream) -> io::Result<Self> {
        socket.set_nodelay(true)?;
        socket.set_read_timeout(Some(Duration::from_millis(200)))?;
        socket.set_write_timeout(Some(Duration::from_secs(2)))?;
        socket.write_all(b"zIDSESSION\0")?;
        Ok(Self {
            stream: BufReader::with_capacity(1024, socket),
            id: 0,
            sent: 0,
            reply: Vec::with_capacity(256),
            last: Instant::now(),
        })
    }
    // Exactly one outstanding request per worker. Never assign a verdict to a different file.
    pub fn begin(previous: Option<Self>) -> io::Result<Self> {
        let mut session = match previous {
            Some(mut old) if old.last.elapsed() < Duration::from_secs(10) && old.id < 1024 => {
                old.sent = 0;
                old
            }
            stale => {
                if let Some(stale) = stale {
                    stale.close();
                }
                Self::open(client::connect()?)?
            }
        };
        session.id += 1;
        session.stream.get_mut().write_all(b"zINSTREAM\0")?;
        Ok(session)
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

        self.stream.get_mut().write_all(&length.to_be_bytes())?;
        self.stream.get_mut().write_all(data)?;

        self.sent += data.len() as u64;

        Ok(())
    }

    /* -------------------- FINALISE SCAN -------------------- */

    pub fn finish(&mut self, keep_running: &mut impl FnMut() -> bool) -> io::Result<ClamVerdict> {
        self.stream.get_mut().write_all(&0_u32.to_be_bytes())?;
        self.reply.clear();
        let mut start = Instant::now();
        loop {
            let control_start = Instant::now();
            if !keep_running() {
                return Err(io::Error::new(io::ErrorKind::Interrupted, "Cancelled"));
            }
            // User pauses should not consume the client-side verdict timeout.
            start += control_start.elapsed();
            if start.elapsed() >= SCAN_TIMEOUT {
                return Err(io::Error::new(
                    io::ErrorKind::TimedOut,
                    "ClamAV verdict timed out",
                ));
            }
            let buf = match self.stream.fill_buf() {
                Ok([]) => return Err(io::Error::other("ClamAV closed the session.")),
                Ok(data) => data,
                Err(e)
                    if matches!(
                        e.kind(),
                        io::ErrorKind::TimedOut
                            | io::ErrorKind::WouldBlock
                            | io::ErrorKind::Interrupted
                    ) =>
                {
                    continue;
                }
                Err(e) => return Err(e),
            };
            let end = buf.iter().position(|b| *b == 0);
            let n = end.unwrap_or(buf.len());
            if self.reply.len() + n > MAX_RESPONSE_SIZE as usize {
                return Err(io::Error::other("ClamAV response too long"));
            }
            self.reply.extend_from_slice(&buf[..n]);
            self.stream.consume(n + usize::from(end.is_some()));
            if end.is_some() {
                break;
            }
        }
        self.last = Instant::now();
        let line = std::str::from_utf8(&self.reply).map_err(io::Error::other)?;
        let (id, body) = line
            .split_once(": ")
            .ok_or_else(|| io::Error::other("Missing ClamAV session ID"))?;
        if id.parse::<u64>().ok() != Some(self.id) {
            return Err(io::Error::other("Unexpected ClamAV session ID"));
        }
        parse_response(body)
    }

    pub fn close(mut self) {
        let _ = self.stream.get_mut().write_all(b"zEND\0");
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
    fn encrypted_archives_are_not_malware_verdicts() {
        for suffix in ["Zip", "RAR", "7Zip", "Archive"] {
            let reply = format!("stream: Heuristics.Encrypted.{suffix} FOUND");
            assert!(matches!(parse_response(&reply), Ok(ClamVerdict::Encrypted(_))));
        }
        assert!(matches!(parse_response("stream: Example.Encrypted.Zip FOUND"), Ok(ClamVerdict::Found(_))));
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

#[cfg(test)]
mod session_tests {
    use super::*;
    use std::{io::Read, net::TcpListener, thread};

    #[test]
    fn session_reuses_socket_and_rejects_mismatched_reply() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = thread::spawn(move || {
            let (mut peer, _) = listener.accept().unwrap();
            peer.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
            let mut session = [0; 11];
            peer.read_exact(&mut session).unwrap();
            assert_eq!(&session, b"zIDSESSION\0");
            for id in [1, 2, 99] {
                let mut command = [0; 10];
                peer.read_exact(&mut command).unwrap();
                assert_eq!(&command, b"zINSTREAM\0");
                let mut data = [0; 11];
                peer.read_exact(&mut data).unwrap();
                assert_eq!(&data, b"\0\0\0\x03abc\0\0\0\0");
                peer.write_all(format!("{id}: stream: OK\0").as_bytes())
                    .unwrap();
            }
        });
        let mut previous = Some(ClamStream::open(TcpStream::connect(addr).unwrap()).unwrap());
        for i in 1..=3 {
            let mut stream = ClamStream::begin(previous.take()).unwrap();
            stream.send_chunk(b"abc").unwrap();
            let verdict = stream.finish(&mut || true);
            if i == 3 {
                assert!(verdict.unwrap_err().to_string().contains("session ID"));
            } else {
                assert_eq!(verdict.unwrap(), ClamVerdict::NoMatch);
                previous = Some(stream);
            }
        }
        handle.join().unwrap();
    }

    #[test]
    fn cancel_while_waiting_for_silent_server() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let socket = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
        let (_peer, _) = listener.accept().unwrap();
        let mut stream = ClamStream::begin(Some(ClamStream::open(socket).unwrap())).unwrap();
        let mut polls = 0;
        let error = stream
            .finish(&mut || {
                polls += 1;
                polls < 2
            })
            .unwrap_err();
        assert_eq!(error.kind(), io::ErrorKind::Interrupted);
    }
}

#[cfg(test)]
#[path = "../../tests/suite/stream_memory.rs"]
mod stream_memory;
