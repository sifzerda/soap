use super::exclusions::{Exclusions, Rule};
use crate::error::{blocking, maintenance, AppError, AppResult};
use serde::Serialize;
use serde_json::Value;
use std::{fs, io::{ErrorKind, Read}, path::{Path, PathBuf}};

#[derive(Serialize)]
struct Finding {
    firefox: Option<&'static str>,
    indicator: Option<&'static str>,
    kind: &'static str,
    name: String,
    location: String,
    evidence: Vec<&'static str>,
}

#[derive(Default, Serialize)]
pub struct Review {
    apps: usize,
    manifests: usize,
    firefox_profiles: usize,
    firefox_extensions: usize,
    skipped: usize,
    limited: bool,
    items: Vec<Finding>,
}

impl Review {
    fn add(&mut self, kind: &'static str, name: String, location: String, evidence: Vec<&'static str>) {
        self.record(kind, name, location, evidence, None);
    }

    fn record(&mut self, kind: &'static str, name: String, location: String,
              mut evidence: Vec<&'static str>, firefox: Option<&'static str>) {
        let indicator = lookup(&name, kind);
        if indicator.is_some() {
            evidence.insert(0, "Listed name or numeric version match. Verify the publisher and version before taking action.");
        }
        if evidence.is_empty() { return; }
        if self.items.len() >= 500 { self.limited = true; return; }
        self.items.push(Finding { kind, name: label(&name), location, evidence, indicator, firefox });
    }
}

pub(super) fn label(value: &str) -> String {
    value.chars().filter(|c| !c.is_control() && !matches!(*c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')).take(160).collect()
}

#[derive(serde::Deserialize)]
struct Catalogue {
    version: u32,
    entries: Vec<Definition>,
}

#[derive(serde::Deserialize)]
struct Definition {
    id: String,
    names: Vec<String>,
    scope: String,
}

static CATALOGUE: std::sync::LazyLock<Option<Catalogue>> = std::sync::LazyLock::new(|| {
    serde_json::from_str::<Catalogue>(include_str!("../../../src/rules/adware.json"))
        .ok().filter(|db| db.version == 1 && !db.entries.is_empty())
});

fn numeric_version(value: &str) -> bool {
    let mut parts = value.split('.');
    for n in 0..4 {
        let Some(part) = parts.next() else { return n > 0 };
        if part.is_empty() || part.len() > 6 || !part.bytes().all(|c| c.is_ascii_digit()) {
            return false;
        }
    }
    parts.next().is_none()
}

pub(super) fn lookup(name: &str, kind: &str) -> Option<&'static str> {
    if !matches!(kind, "Application" | "Extension") || name.len() > 256 { return None; }
    let name = name.trim();
    let base = match name.rsplit_once(' ') {
        Some((base, version)) if numeric_version(version) => base.trim_end(),
        _ => name,
    };
    let db = CATALOGUE.as_ref()?;
    db.entries.iter().find(|rule| {
        (rule.scope == "Both" || rule.scope == kind) &&
        rule.names.iter().any(|alias| alias.eq_ignore_ascii_case(name) || alias.eq_ignore_ascii_case(base))
    }).map(|rule| rule.id.as_str())
}

fn broad(value: &Value) -> bool {
    value.as_array().is_some_and(|a| a.iter().any(|v| matches!(v.as_str(),
        Some("<all_urls>" | "*://*/*" | "https://*/*" | "http://*/*"))))
}

fn reasons(m: &Value) -> Vec<&'static str> {
    let mut result = Vec::new();
    let settings = &m["chrome_settings_overrides"];
    if settings["search_provider"].is_object() { result.push("Declares a search provider override."); }
    if settings["homepage"].is_string() { result.push("Declares a homepage override."); }
    if settings["startup_pages"].as_array().is_some_and(|v| !v.is_empty()) { result.push("Declares startup page overrides."); }
    if m["chrome_url_overrides"]["newtab"].is_string() { result.push("Replaces the new tab page."); }
    let perms = &m["permissions"];
    let has = |key: &str| perms.as_array().is_some_and(|p| p.iter().any(|v| v.as_str() == Some(key)));
    if has("proxy") { result.push("Requests browser proxy control."); }
    let wide = broad(perms) || broad(&m["host_permissions"]) ||
        m["content_scripts"].as_array().is_some_and(|scripts| scripts.iter().any(|s| broad(&s["matches"])));
    if wide && (has("webRequestBlocking") || has("declarativeNetRequest") || has("declarativeNetRequestWithHostAccess")) {
        result.push("Broad site access with request filtering. This is common in legitimate content blockers.");
    }
    if wide && (has("cookies") || has("history")) { result.push("Broad site access with cookie or history permissions."); }
    result
}

fn allowed(path: &Path, rules: &Exclusions) -> bool {
    if !path.is_absolute() || rules.under_folder(path) { return false; }
    path.ancestors().all(|p| {
        let Ok(meta) = fs::symlink_metadata(p) else { return false };
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if meta.file_attributes() & (0x400 | 0x1000 | 0x40000 | 0x400000) != 0 { return false; }
        }
        !meta.is_symlink() && (meta.is_dir() || (p == path && meta.is_file()))
    })
}

fn entries(root: &Path, rules: &Exclusions, report: &mut Review, cap: usize, budget: &mut usize) -> Vec<PathBuf> {
    if !allowed(root, rules) {
        if !matches!(fs::symlink_metadata(root),Err(e) if e.kind() == ErrorKind::NotFound) { report.skipped += 1; }
        return Vec::new();
    }
    let Ok(dir) = fs::read_dir(root) else { report.skipped += 1; return Vec::new() };
    let mut paths = Vec::new();
    for (i,entry) in dir.enumerate() {
        if i == cap || *budget == 0 { report.limited = true; break; }
        *budget -= 1;
        match entry {
            Ok(e) if e.file_type().is_ok_and(|t| t.is_dir()) => paths.push(e.path()),
            Ok(_) => (),
            Err(_) => report.skipped += 1,
        }
    }
    paths
}

pub(super) fn bounded_file(file: &Path, rules: &Exclusions, max: u64) -> Option<Vec<u8>> {
    if rules.file(file) || !allowed(file,rules) { return None; }
    let mut options = fs::File::options();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(0x00200000);
    }
    let handle = options.open(file).ok()?;
    let meta = handle.metadata().ok()?;
    if !meta.is_file() || meta.len() > max { return None; }
    let mut data = Vec::new();
    handle.take(max+1).read_to_end(&mut data).ok()?;
    if data.len() as u64 > max { return None; }
    Some(data)
}

fn metadata_json(file: &Path, rules: &Exclusions, max: u64) -> Option<Value> {
    serde_json::from_slice(&bounded_file(file, rules, max)?).ok()
}

fn manifest(file: &Path, rules: &Exclusions) -> Option<Value> {
    let json = metadata_json(file, rules, 256 * 1024)?;
    (json.is_object() && json["name"].is_string() && json["version"].is_string()).then_some(json)
}

fn leaf(path: &Path) -> &str {
    path.file_name().and_then(|n| n.to_str()).unwrap_or_default()
}

fn extensions(local: &Path, rules: &Exclusions, report: &mut Review) {
    let mut budget = 8192;
    let mut attempts = 0;
    for (browser,dir) in [("Chrome","Google/Chrome"),("Edge","Microsoft/Edge"),("Brave","BraveSoftware/Brave-Browser"),("Vivaldi","Vivaldi")] {
        for profile in entries(&local.join(dir).join("User Data"),rules,report,256,&mut budget) {
            let profile_name = leaf(&profile);
            if profile_name != "Default" && !profile_name.strip_prefix("Profile ").is_some_and(|v|
                !v.is_empty() && v.len() <= 8 && v.bytes().all(|c| c.is_ascii_digit())) { continue; }
            for extension in entries(&profile.join("Extensions"),rules,report,512,&mut budget) {
                let id = leaf(&extension);
                if id.len() != 32 || !id.bytes().all(|b| (b'a'..=b'p').contains(&b)) { continue; }
                for version in entries(&extension,rules,report,8,&mut budget) {
                    if attempts >= 512 { report.limited = true; return; }
                    attempts += 1;
                    let Some(json) = manifest(&version.join("manifest.json"),rules) else { report.skipped += 1; continue };
                    report.manifests += 1;
                    let name = json["name"].as_str().unwrap_or_default().to_owned();
                    let title = if name.starts_with("__MSG_") || name.is_empty() { "Localised extension".to_owned() } else { name };
                    let v = label(json["version"].as_str().unwrap_or_default());
                    report.add("Extension",title,format!("{browser} · {profile_name} · {id} · {v}"),reasons(&json));
                }
            }
        }
    }
}

#[cfg(windows)]
pub(super) const POLICY_ROOTS: &[(&str,&str)] = &[("Chrome",r"Software\Policies\Google\Chrome"),("Edge",r"Software\Policies\Microsoft\Edge"),("Brave",r"Software\Policies\BraveSoftware\Brave"),("Vivaldi",r"Software\Policies\Vivaldi")];

#[cfg(windows)]
fn registry(report: &mut Review) {
    use winreg::{RegKey, enums::{HKEY_CURRENT_USER,HKEY_LOCAL_MACHINE}};
    for (hive,scope) in [(HKEY_CURRENT_USER,"Current user"),(HKEY_LOCAL_MACHINE,"All users")] {
        let root = RegKey::predef(hive);
        for key in [r"Software\Microsoft\Windows\CurrentVersion\Uninstall",r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"] {
            let apps = match root.open_subkey(key) {
                Ok(k) => k,
                Err(e) => { report.skipped += usize::from(e.kind() != ErrorKind::NotFound); continue; }
            };
            for (i,entry) in apps.enum_keys().take(1025).enumerate() {
                if i >= 1024 { report.limited = true; break; }
                let Ok(app) = entry.and_then(|id| apps.open_subkey(id)) else { report.skipped += 1; continue };
                let Ok(name) = app.get_value::<String,_>("DisplayName") else { continue };
                report.apps += 1;
                report.add("Application",name,scope.to_owned(),Vec::new());
            }
        }
        for &(browser,path) in POLICY_ROOTS {
            let policy = match root.open_subkey(path) {
                Ok(k) => k,
                Err(e) => { report.skipped += usize::from(e.kind() != ErrorKind::NotFound); continue; }
            };
            let mut clues = Vec::new();
            for (field,reason) in [("HomepageLocation","A policy specifies the homepage."),("DefaultSearchProviderSearchURL","A policy specifies the search provider URL."),("NewTabPageLocation","A policy specifies the new tab location.")] {
                match policy.get_raw_value(field) {
                    Ok(_) => clues.push(reason),
                    Err(e) => report.skipped += usize::from(e.kind() != ErrorKind::NotFound),
                }
            }
            match policy.open_subkey("ExtensionInstallForcelist") {
                Ok(k) => if k.enum_values().take(32).any(|entry| entry.is_ok_and(|(key,_)| !key.is_empty())) {
                    clues.push("A policy lists extensions for automatic installation.");
                },
                Err(e) => report.skipped += usize::from(e.kind() != ErrorKind::NotFound),
            }
            report.add("Policy",format!("{browser} management"),scope.to_owned(),clues);
        }
    }
}

#[tauri::command]
pub async fn review_adware(exclusions: Vec<Rule>) -> AppResult<Review> {
    blocking(move || {
        let _guard = maintenance("Finish the current scan or maintenance before running this review.")?;
        let rules = Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
        if CATALOGUE.is_none() { return Err(AppError::Invalid("The bundled adware catalogue is invalid.")); }
        let mut report = Review::default();
        #[cfg(windows)]
        {
            registry(&mut report);
            let appdata = dirs::home_dir().ok_or(AppError::NoProfile)?.join("AppData");
            let local = dirs::data_local_dir().ok_or(AppError::NoProfile)?;
            if local == appdata.join("Local")
                && !local.to_string_lossy().starts_with(r"\\") {
                firefox::inspect(&local, &appdata.join("Roaming"), &rules, &mut report);
                extensions(&local,&rules,&mut report);
            } else { report.skipped += 1; }
        }
        #[cfg(not(windows))]
        { let _ = rules; report.skipped += 1; }
        Ok(report)
    }).await
}

#[path = "firefox.rs"]
mod firefox;

#[cfg(test)]
#[path = "../../tests/suite/adware.rs"]
mod tests;
