use super::*;
use std::{io::Read, net::TcpListener};

fn response(reply: &'static [u8]) -> io::Result<String> {
    let listener = TcpListener::bind("127.0.0.1:0")?;
    let socket = TcpStream::connect(listener.local_addr()?)?;
    socket.set_read_timeout(Some(COMMAND_TIMEOUT))?;
    let (mut peer, _) = listener.accept()?;
    peer.set_read_timeout(Some(COMMAND_TIMEOUT))?;
    let server = std::thread::spawn(move || {
        let mut command = [0; 9];
        peer.read_exact(&mut command).unwrap();
        assert_eq!(&command, b"nVERSION\n");
        peer.write_all(reply).unwrap();
    });
    let result = probe(socket);
    server.join().unwrap();
    result
}

#[test]
fn one_version_request_checks_readiness() {
    assert_eq!(
        response(b"ClamAV Test/1/date\n").unwrap(),
        "ClamAV Test/1/date"
    );
}

#[test]
fn invalid_or_incomplete_replies_do_not_signal_readiness() {
    for reply in [b"PONG\n".as_slice(), b"ClamAV Test", b"", b"ClamAV \n"] {
        assert!(response(reply).is_err());
    }
}
