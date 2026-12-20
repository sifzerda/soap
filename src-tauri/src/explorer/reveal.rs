use std::{os::windows::ffi::OsStrExt, path::Path, ptr::null};
use windows_sys::Win32::{
    Foundation::RPC_E_CHANGED_MODE,
    System::Com::{COINIT_APARTMENTTHREADED, CoInitializeEx, CoUninitialize},
    UI::Shell::{ILCreateFromPathW, ILFree, SHOpenFolderAndSelectItems},
};

pub(super) fn select(path: &Path) -> Result<(), String> {
    let wide: Vec<_> = path.as_os_str().encode_wide().chain([0]).collect();
    // SAFETY: the validated, NUL-terminated local path stays alive during parsing.
    // A count of zero selects the absolute PIDL in its parent without invoking its default verb.
    let selected = unsafe {
        let init = CoInitializeEx(null(), COINIT_APARTMENTTHREADED as u32);
        if init < 0 && init != RPC_E_CHANGED_MODE {
            return Err("Could not initialise Windows Explorer integration.".into());
        }
        let item = ILCreateFromPathW(wide.as_ptr());
        let ok = if item.is_null() {
            false
        } else {
            let result = SHOpenFolderAndSelectItems(item, 0, null(), 0);
            ILFree(item);
            result == 0
        };
        // A worker may already have a different COM apartment owned by another caller.
        if init >= 0 {
            CoUninitialize();
        }
        ok
    };
    if !selected {
        return Err("Explorer could not select this file. It may have moved.".into());
    }
    Ok(())
}
