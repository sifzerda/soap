use std::{
    io::{self, BufRead, BufReader, Read, Write},
    net::{SocketAddr, TcpStream},
    time::Duration,
};

const ADDRESS: &str = "127.0.0.1:3310";

const CONNECT_TIMEOUT: Duration = Duration::from_secs(2);
const COMMAND_TIMEOUT: Duration = Duration::from_secs(5);

const MAX_RESPONSE_SIZE: u64 = 4096;

/* -------------------- CONNECTION -------------------- */

pub(super) fn connect() -> io::Result<TcpStream> {
    let address = ADDRESS
        .parse::<SocketAddr>()
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidInput, error))?;

    let stream = TcpStream::connect_timeout(&address, CONNECT_TIMEOUT)?;

    stream.set_read_timeout(Some(COMMAND_TIMEOUT))?;
    stream.set_write_timeout(Some(COMMAND_TIMEOUT))?;

    Ok(stream)
}

/* -------------------- COMMAND -------------------- */

pub(super) fn send_command(command: &str) -> io::Result<String> {
    request(connect()?, command)
}

fn request(mut stream: TcpStream, command: &str) -> io::Result<String> {
    stream.write_all(command.as_bytes())?;

    let mut reader = BufReader::new(stream).take(MAX_RESPONSE_SIZE);
    let mut response = String::new();

    let bytes = reader.read_line(&mut response)?;

    if bytes == 0 || !response.ends_with('\n') {
        return Err(io::Error::other("Incomplete ClamAV response."));
    }

    Ok(response.trim().to_string())
}

/* -------------------- VERSION -------------------- */

pub fn version() -> io::Result<String> {
    probe(connect()?)
}

fn probe(stream: TcpStream) -> io::Result<String> {
    let response = request(stream, "nVERSION\n")?;

    if !response.starts_with("ClamAV ") {
        return Err(io::Error::other("Invalid ClamAV version response."));
    }

    Ok(response)
}
#[cfg(test)]
#[path = "../../tests/suite/clamav_probe.rs"]
mod probe_tests;
