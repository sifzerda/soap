use super::*;
use std::{io::Read, net::TcpListener, thread};

#[test]
fn verdict_can_span_multiple_receive_buffers() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    let peer = thread::spawn(move || {
        let (mut socket, _) = listener.accept().unwrap();
        socket.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mut request = [0u8; 25];
        socket.read_exact(&mut request).unwrap();
        socket.write_all(format!("1: stream: {} FOUND\0", "X".repeat(3000)).as_bytes()).unwrap();
    });
    let session = ClamStream::open(TcpStream::connect(addr).unwrap()).unwrap();
    let mut stream = ClamStream::begin(Some(session)).unwrap();
    let verdict = stream.finish(&mut || true).unwrap();
    assert_eq!(verdict, ClamVerdict::Found("X".repeat(3000)));
    peer.join().unwrap();
}
