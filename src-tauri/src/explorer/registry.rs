use std::io;
use winreg::{RegKey, enums::HKEY_CURRENT_USER};

const KEYS: [&str; 2] = [
    r"Software\Classes\*\shell\com.sifzerda.soap.scan",
    r"Software\Classes\Directory\shell\com.sifzerda.soap.scan",
];

fn owned(key: &RegKey) -> io::Result<()> {
    if key.get_value::<String, _>("SoapOwner").ok().as_deref() != Some("com.sifzerda.soap") {
        return Err(io::Error::other(
            "An unrecognised Explorer entry already exists.",
        ));
    }
    Ok(())
}
pub fn configure(enable: Option<bool>) -> io::Result<String> {
    let root = RegKey::predef(HKEY_CURRENT_USER);
    let exe = std::env::current_exe()?;
    let exe = exe
        .to_str()
        .ok_or_else(|| io::Error::other("Unsupported executable path."))?;
    let cmd = super::request::command(exe);
    let mut count = 0;
    let mut stale = false;
    for path in KEYS {
        match root.open_subkey(path) {
            Ok(key) => {
                owned(&key)?;
                if enable == Some(false) {
                    drop(key);
                    match root.delete_subkey(format!(r"{path}\command")) {
                        Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
                        _ => {}
                    }
                    root.delete_subkey(path)?;
                    continue;
                }
                if enable.is_none() {
                    count += 1;
                    stale |= key
                        .open_subkey("command")
                        .and_then(|k| k.get_value::<String, _>(""))
                        .ok()
                        .as_deref()
                        != Some(cmd.as_str());
                    continue;
                }
            }
            Err(e) if e.kind() == io::ErrorKind::NotFound => {}
            Err(e) => return Err(e),
        }
        if enable == Some(true) {
            let (key, _) = root.create_subkey(path)?;
            key.set_value("SoapOwner", &"com.sifzerda.soap")?;
            key.set_value("", &"Scan with Soap Shield")?;
            key.set_value("Icon", &format!(r#""{exe}",0"#))?;
            key.set_value("MultiSelectModel", &"Single")?;
            key.create_subkey("command")?.0.set_value("", &cmd)?;
            count += 1;
        }
    }
    Ok(match count {
        0 => "off",
        2 if !stale => "on",
        _ => "partial",
    }
    .into())
}
