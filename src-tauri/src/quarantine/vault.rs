use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{self, Read, Write},
    path::{Component, Path, PathBuf},
};
use uuid::Uuid;

#[derive(Serialize, Deserialize, Debug)]
pub struct Finding {
    pub path: PathBuf,
    pub name: String,
    pub hash: String,
    pub size: u64,
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Item {
    pub id: Uuid,
    pub time: i64,
    pub finding: Finding,
}
pub struct Vault {
    pub home: PathBuf,
    pub root: PathBuf,
}

fn reject(msg: &str) -> io::Error {
    io::Error::other(msg.to_owned())
}
const RECORD_LIMIT: u64 = 1024 * 1024;

fn encode_record(value: &impl Serialize) -> io::Result<Vec<u8>> {
    let data = serde_json::to_vec(value)?;
    if data.len() as u64 > RECORD_LIMIT {
        return Err(reject("Quarantine record exceeds 1 MiB."));
    }
    Ok(data)
}

fn read_record(path: &Path, data: &mut Vec<u8>) -> io::Result<()> {
    data.clear();
    let check = |meta: fs::Metadata| -> io::Result<()> {
        if !meta.is_file() || meta.len() > RECORD_LIMIT {
            return Err(reject("Expected a regular quarantine record up to 1 MiB."));
        }
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if meta.file_attributes() & 0x400 != 0 {
                return Err(reject("Linked quarantine records are unsupported."));
            }
        }
        Ok(())
    };
    check(fs::symlink_metadata(path)?)?;
    let mut options = File::options();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(0x00200000).share_mode(1);
    }
    let file = options.open(path)?;
    check(file.metadata()?)?;
    file.take(RECORD_LIMIT + 1).read_to_end(data)?;
    if data.len() as u64 > RECORD_LIMIT {
        return Err(reject("Quarantine record exceeds 1 MiB."));
    }
    Ok(())
}

fn safe_dir(path: &Path) -> io::Result<()> {
    for part in path.ancestors() {
        let m = fs::symlink_metadata(part)?;
        if !m.is_dir() || m.is_symlink() {
            return Err(reject("Linked folders are unsupported."));
        }
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if m.file_attributes() & 0x400 != 0 {
                return Err(reject("Reparse points are unsupported."));
            }
        }
    }
    Ok(())
}

impl Vault {
    fn check(&self, p: &Path) -> io::Result<()> {
        let rel = p
            .strip_prefix(&self.home)
            .map_err(|_| reject("Outside your user profile."))?;
        if !["Downloads", "Desktop", "Documents"]
            .iter()
            .any(|d| rel.starts_with(d))
            || rel.components().count() < 2
            || rel.components().any(|c| {
                !matches!(c, Component::Normal(_)) || {
                    let s = c.as_os_str().to_string_lossy();
                    s.contains(':') || s.ends_with([' ', '.']) || s.contains('\u{fffd}')
                }
            })
            || p.starts_with(&self.root)
        {
            return Err(reject(
                "Only regular files under Downloads, Desktop or Documents are supported.",
            ));
        }
        safe_dir(p.parent().ok_or_else(|| reject("Missing parent"))?)
    }
    fn data(&self, id: Uuid) -> PathBuf {
        self.root.join(format!("{id}.isolated"))
    }
    fn meta(&self, id: Uuid) -> PathBuf {
        self.root.join(format!("{id}.json"))
    }
    pub fn list(&self) -> io::Result<Vec<Item>> {
        safe_dir(&self.root)?;
        let mut items = vec![];
        let mut scratch = Vec::new();
        for entry in fs::read_dir(&self.root)? {
            let p = entry?.path();
            if p.extension().and_then(|s| s.to_str()) != Some("isolated") {
                continue;
            }
            let id = p
                .file_stem()
                .unwrap()
                .to_string_lossy()
                .parse()
                .map_err(|_| reject("Invalid quarantine identifier"))?;
            items.push(self.read_into(id, &mut scratch)?);
        }
        items.sort_by_key(|i| std::cmp::Reverse(i.time));
        Ok(items)
    }
    fn read(&self, id: Uuid) -> io::Result<Item> {
        self.read_into(id, &mut Vec::new())
    }

    fn read_into(&self, id: Uuid, scratch: &mut Vec<u8>) -> io::Result<Item> {
        read_record(&self.meta(id), scratch)?;
        let item: Item = serde_json::from_slice(scratch)?;
        if item.id != id {
            return Err(reject("Invalid quarantine record"));
        }
        Ok(item)
    }
    pub fn isolate(&self, finding: Finding, time: i64) -> io::Result<()> {
        safe_dir(&self.root)?;
        self.check(&finding.path)?;
        let id = Uuid::new_v4();
        let item = Item { id, time, finding };
        let metadata_path = self.meta(id);
        let mut record = File::create_new(&metadata_path)?;
        let result = (|| {
            record.write_all(&encode_record(&item)?)?;
            record.sync_all()?;
            transfer(&item.finding.path, &self.data(id), &item.finding)
        })();
        drop(record);
        if result.is_err() {
            let _ = fs::remove_file(metadata_path);
        }
        result
    }
    pub fn verify(&self, id: Uuid, hash: &str, original: &Path) -> io::Result<Option<String>> {
        safe_dir(&self.root)?;
        let item = self.read(id)?;
        if item.finding.hash != hash || item.finding.path != original {
            return Err(reject("Record changed. Refresh Quarantine."));
        }
        drop(verified(&self.data(id), &item.finding)?);
        let destination = self.check(original).and_then(|_| match fs::symlink_metadata(original) {
            Ok(_) => Err(reject("The original location is occupied.")),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e),
        });
        Ok(destination.err().map(|e| e.to_string()))
    }

    pub fn restore(&self, id: Uuid) -> io::Result<()> {
        safe_dir(&self.root)?;
        let item = self.read(id)?;
        self.check(&item.finding.path)?;
        transfer(&self.data(id), &item.finding.path, &item.finding)?;
        let _ = fs::remove_file(self.meta(id));
        Ok(())
    }
}

fn transfer(src: &Path, dst: &Path, f: &Finding) -> io::Result<()> {
    if dst.try_exists()? {
        return Err(reject("Destination already exists. Nothing was replaced."));
    }
    let _file = verified(src, f)?;
    #[cfg(windows)]
    return rename_handle(&_file, dst);
    #[cfg(all(test, unix))]
    {
        fs::hard_link(src, dst)?;
        fs::remove_file(src)
    }
    #[cfg(all(not(windows), not(all(test, unix))))]
    Err(reject("Quarantine requires Windows."))
}
#[cfg(test)]
#[path = "../../tests/suite/quarantine.rs"]
mod tests;

#[cfg(windows)]
fn rename_handle(file: &File, dst: &Path) -> io::Result<()> {
    use std::os::windows::{ffi::OsStrExt, io::AsRawHandle};
    use windows_sys::Win32::Storage::FileSystem::*;
    let h = file.as_raw_handle();
    let name: Vec<u16> = dst.as_os_str().encode_wide().collect();
    let len = size_of::<FILE_RENAME_INFO>() + name.len() * 2;
    let mut buf = vec![0usize; len.div_ceil(size_of::<usize>())];
    let ptr = buf.as_mut_ptr().cast::<FILE_RENAME_INFO>();
    // Pointer-aligned zeroed storage leaves ReplaceIfExists false. The trailing
    // UTF-16 array has room for the entire absolute destination plus a terminator.
    unsafe {
        (*ptr).FileNameLength = (name.len() * 2) as u32;
        std::ptr::copy_nonoverlapping(
            name.as_ptr(),
            (&raw mut (*ptr).FileName).cast::<u16>(),
            name.len(),
        );
        if SetFileInformationByHandle(h, FileRenameInfo, ptr.cast(), len as u32) == 0 {
            return Err(io::Error::last_os_error());
        }
    }
    Ok(())
}

fn verified(src: &Path, f: &Finding) -> io::Result<File> {
    let m = fs::symlink_metadata(src)?;
    if !m.is_file() || m.is_symlink() {
        return Err(reject("Expected a regular file."));
    }
    let mut opts = File::options();
    opts.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::{MetadataExt, OpenOptionsExt};
        if m.file_attributes() & 0x404 != 0 {
            return Err(reject("System files and reparse points are blocked."));
        }
        opts.access_mode(0x80010000)
            .share_mode(0)
            .custom_flags(0x00200000);
    }
    let mut file = opts.open(src)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if file.metadata()?.nlink() != 1 {
            return Err(reject("Hard links are unsupported."));
        }
    }
    if file.metadata()?.len() != f.size {
        return Err(reject("File size changed. Scan again."));
    }
    let mut hash = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hash.update(&buf[..n]);
    }
    if hex::encode(hash.finalize()) != f.hash {
        return Err(reject("SHA-256 mismatch. File left in place."));
    }

    #[cfg(windows)]
    {
        use std::os::windows::io::AsRawHandle;
        use windows_sys::Win32::Storage::FileSystem::*;
        let h = file.as_raw_handle();
        let mut info = BY_HANDLE_FILE_INFORMATION::default();
        // The exclusive handle stays open from verification through the rename.
        if unsafe { GetFileInformationByHandle(h, &mut info) } == 0 {
            return Err(io::Error::last_os_error());
        }
        if info.nNumberOfLinks != 1 || info.dwFileAttributes & 0x414 != 0 {
            return Err(reject("Linked or protected file."));
        }
    }
    Ok(file)
}

#[derive(Serialize, Deserialize)]
pub struct Removal {
    pub item: Item,
    pub time: i64,
    #[serde(default)]
    pub status: String,
}

impl Vault {
    pub fn removals(&self) -> io::Result<Vec<Removal>> {
        safe_dir(&self.root)?;
        let mut rows = Vec::new();
        let mut scratch = Vec::new();
        for entry in fs::read_dir(&self.root)? {
            let entry = entry?;
            let path = entry.path();
            let status = match path.extension().and_then(|s| s.to_str()) {
                Some("removed") => "Removed",
                Some("pending") => "Unconfirmed",
                Some("failed") => "Failed",
                _ => continue,
            };
            if !entry.file_type()?.is_file() {
                continue;
            }
            read_record(&path, &mut scratch)?;
            let mut row: Removal = serde_json::from_slice(&scratch)?;
            row.status = status.into();
            rows.push(row);
        }
        rows.sort_by_key(|row| std::cmp::Reverse(row.time));
        Ok(rows)
    }

    pub fn remove(&self, id: Uuid, hash: &str, confirmation: &str, time: i64) -> io::Result<()> {
        if confirmation != "DELETE" {
            return Err(reject("Type DELETE to confirm."));
        }
        safe_dir(&self.root)?;
        let item = self.read(id)?;
        if item.finding.hash != hash {
            return Err(reject("Record changed. Refresh the list."));
        }
        // The original path is informational only. Never use it as a deletion target.
        let path = self.data(id);
        let file = verified(&path, &item.finding)?;
        let pending = self.root.join(format!("{}.pending", Uuid::new_v4()));
        let data = encode_record(&Removal {
            item,
            time,
            status: String::new(),
        })?;
        let mut record = File::create_new(&pending)?;
        record.write_all(&data)?;
        record.sync_all()?;
        drop(record);
        if let Err(e) = dispose(file, &path) {
            let _ = fs::rename(&pending, pending.with_extension("failed"));
            return Err(e);
        }
        if path.try_exists()? {
            return Err(reject("Removal unconfirmed. Refresh Quarantine."));
        }
        fs::rename(&pending, pending.with_extension("removed"))
            .map_err(|_| reject("File removed. Audit entry remains unconfirmed."))?;
        let _ = fs::remove_file(self.meta(id));
        Ok(())
    }
}

#[cfg(windows)]
fn dispose(file: File, _path: &Path) -> io::Result<()> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::*;
    let info = FILE_DISPOSITION_INFO { DeleteFile: 1 };
    // Windows acts on the same exclusive handle used for hashing and link checks.
    let ok = unsafe {
        SetFileInformationByHandle(
            file.as_raw_handle(),
            FileDispositionInfo,
            (&raw const info).cast(),
            size_of::<FILE_DISPOSITION_INFO>() as u32,
        )
    };
    if ok == 0 {
        return Err(io::Error::last_os_error());
    }
    drop(file);
    Ok(())
}

#[cfg(all(test, unix))]
fn dispose(_file: File, path: &Path) -> io::Result<()> {
    fs::remove_file(path)
}

#[cfg(all(not(windows), not(all(test, unix))))]
fn dispose(_: File, _: &Path) -> io::Result<()> {
    Err(reject("Removal requires Windows."))
}
