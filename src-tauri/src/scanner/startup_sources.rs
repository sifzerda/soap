use serde::Serialize;

#[derive(Serialize)]
pub(crate) struct Item {
    pub(crate) name: String,
    pub(crate) source: &'static str,
    pub(crate) path: Option<String>,
    pub(crate) publisher: Option<String>,
    pub(crate) state: &'static str,
}

#[derive(Serialize, Default)]
pub struct Inventory {
    pub(crate) items: Vec<Item>,
    pub(crate) partial: bool,
}

#[cfg(any(windows, test))]
pub(crate) fn executable(command: &str) -> Option<String> {
    let value = command.trim();
    let path = if let Some(tail) = value.strip_prefix('"') {
        let (path, rest) = tail.split_once('"')?;
        if !rest.is_empty() && !rest.starts_with(char::is_whitespace) { return None; }
        path
    } else {
        value.split_whitespace().next()?
    };
    let bytes = path.as_bytes();
    if bytes.len() < 8 || !bytes[0].is_ascii_alphabetic() || &bytes[1..3] != b":\\"
        || !path.to_ascii_lowercase().ends_with(".exe")
        || path[3..].contains([':', '/', '%', '"', '*', '?', '<', '>', '|'])
        || path[3..].split('\\').any(|s| s.is_empty() || s.ends_with([' ', '.']))
        || path.chars().any(char::is_control) {
        return None;
    }
    Some(path.to_owned())
}

#[cfg(windows)]
pub(crate) mod native {
    use super::*;
    use std::{collections::HashMap, fs, io::ErrorKind, path::Path};
    use winreg::{RegKey, enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE}};
    use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;

    const LIMIT: usize = 512;
    type Publishers = HashMap<String,String>;

    fn fixed(path: &str) -> bool {
        let bytes = path.as_bytes();
        if bytes.len() < 3 || !bytes[0].is_ascii_alphabetic() || &bytes[1..3] != b":\\" { return false; }
        let drive = [bytes[0] as u16, 58, 92, 0];
        // The array holds a NUL-terminated drive root. DRIVE_FIXED is 3.
        unsafe { GetDriveTypeW(drive.as_ptr()) == 3 }
    }

    pub(crate) fn status(path: &str) -> &'static str {
        if !fixed(path) { return "Unknown"; }
        use std::os::windows::fs::MetadataExt;
        let mut current = std::path::PathBuf::new();
        for component in Path::new(path).components() {
            current.push(component);
            if !current.is_absolute() { continue; }
            match fs::symlink_metadata(&current) {
                Ok(m) if m.file_attributes() & 0x400 != 0 => return "Unknown",
                Ok(m) if current == Path::new(path) && m.is_file() => return "Found",
                Ok(_) => (),
                Err(e) if e.kind() == ErrorKind::NotFound => return "Missing",
                Err(_) => return "Unknown",
            }
        }
        "Unknown"
    }

    fn publishers(root: &RegKey, base: &str, map: &mut Publishers) {
        let Ok(key) = root.open_subkey(format!(r"{base}\Uninstall")) else { return };
        for name in key.enum_keys().take(1024).flatten() {
            let Ok(app) = key.open_subkey(name) else { continue };
            let Ok(icon) = app.get_value::<String,_>("DisplayIcon") else { continue };
            let icon = icon.rsplit_once(',').filter(|(_,i)| i.trim().parse::<i32>().is_ok())
                .map_or(icon.as_str(), |(path,_)| path);
            let icon = icon.trim().trim_matches('"');
            if icon.len() > 1024 || !icon.to_ascii_lowercase().ends_with(".exe") { continue; }
            if let Ok(company) = app.get_value::<String,_>("Publisher") {
                map.insert(icon.to_ascii_lowercase(), company.chars().take(160).collect());
            }
        }
    }

    impl Inventory {
        fn add(&mut self, source: &'static str, name: String, path: Option<String>, map: &Publishers) {
            let state = "Unknown";
            let publisher = path.as_ref().and_then(|p| map.get(&p.to_ascii_lowercase())).cloned();
            self.items.push(Item { source, name: name.chars().take(256).collect(), path, publisher, state });
        }

        fn registry(&mut self, root: &RegKey, base: &str, source: &'static str, map: &Publishers) {
            let key = match root.open_subkey(format!(r"{base}\Run")) {
                Ok(key) => key,
                Err(e) => { self.partial |= e.kind() != ErrorKind::NotFound; return; }
            };
            for (index, value) in key.enum_values().take(LIMIT + 1).enumerate() {
                if index >= LIMIT || self.items.len() >= LIMIT { self.partial = true; break; }
                let Ok((name,_)) = value else { self.partial = true; continue };
                if name.is_empty() { continue; }
                let path = key.get_value::<String,_>(&name).ok().filter(|v| v.len() <= 8192)
                    .and_then(|v| executable(&v));
                self.add(source, name, path, map);
            }
        }

        fn folder(&mut self, base: Option<std::path::PathBuf>, source: &'static str, map: &Publishers) {
            let Some(base) = base else { self.partial = true; return };
            let dir = base.join(r"Microsoft\Windows\Start Menu\Programs\Startup");
            if !fixed(&dir.to_string_lossy()) { self.partial = true; return; }
            let entries = match fs::read_dir(dir) {
                Ok(entries) => entries,
                Err(e) => { self.partial |= e.kind() != ErrorKind::NotFound; return; }
            };
            for (index, entry) in entries.take(LIMIT + 1).enumerate() {
                if self.items.len() >= LIMIT || index >= LIMIT { self.partial = true; break; }
                let Ok(entry) = entry else { self.partial = true; continue };
                let name = entry.file_name().to_string_lossy().into_owned();
                if name.eq_ignore_ascii_case("desktop.ini") || !entry.file_type().is_ok_and(|t| t.is_file()) { continue; }
                let path = executable(&format!("\"{}\"",entry.path().display()));
                self.add(source, name, path, map);
            }
        }
    }

    pub(crate) fn inspect(resolve: bool) -> Inventory {
        let user = RegKey::predef(HKEY_CURRENT_USER);
        let machine = RegKey::predef(HKEY_LOCAL_MACHINE);
        let base = r"Software\Microsoft\Windows\CurrentVersion";
        let wow = r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion";
        let sources = [(&user,base,"User · Run"), (&machine,base,"All users · Run"), (&machine,wow,"All users · Run (32-bit)")];
        let mut map = Publishers::new();
        let mut report = Inventory::default();
        if resolve { for (root,key,_) in sources { publishers(root,key,&mut map); } }
        for (root,key,label) in sources { report.registry(root,key,label,&map); }
        report.folder(dirs::data_dir(), "User · Startup folder", &map);
        report.folder(std::env::var_os("ProgramData").map(Into::into), "All users · Startup folder", &map);
        if resolve {
            for item in &mut report.items { item.state = item.path.as_deref().map_or("Unknown",status); }
        }
        report.items.sort_by_cached_key(|item| item.name.to_lowercase());
        report
    }
}

#[cfg(test)]
#[path = "../../tests/suite/startup.rs"]
mod tests;
