use super::*;

const PROFILE_LIMIT: usize = 16;
const ADDON_LIMIT: usize = 512;

fn state(addon: &Value) -> &'static str {
    if ["userDisabled","appDisabled","softDisabled"].iter().any(|key| addon[*key].as_bool() == Some(true)) {
        return "Disabled";
    }
    match addon["active"].as_bool() {
        Some(true) => "Active",
        Some(false) => "Inactive",
        None => "Unknown",
    }
}

fn settings(data: &Value, report: &mut Review) -> std::collections::HashMap<String,Vec<&'static str>> {
    let mut result = std::collections::HashMap::<String,Vec<&'static str>>::new();
    let Some(groups) = data.as_object() else { report.skipped += 1; return result };
    if groups.len() > 64 { report.limited = true; }
    for group in groups.values().take(64) {
        for (key,description) in [
            ("homepage_override","Firefox lists an enabled homepage override entry."),
            ("defaultSearch","Firefox lists an enabled default search entry."),
            ("newTabURL","Firefox lists an enabled new tab override entry."),
            ("proxy.settings","Firefox lists an enabled proxy settings entry."),
        ] {
            let Some(setting) = group.get(key) else { continue };
            let Some(records) = setting["precedenceList"].as_array() else { report.skipped += 1; continue };
            if records.len() > 128 { report.limited = true; }
            for record in records.iter().take(128) {
                if record["enabled"].as_bool() != Some(true) { continue; }
                let Some(id) = record["id"].as_str().filter(|v| !v.is_empty() && v.len() <= 256) else { continue };
                let clues = result.entry(id.to_owned()).or_default();
                if !clues.contains(&description) { clues.push(description); }
            }
        }
    }
    result
}

fn profile(root: &Path, origin: &str, rules: &Exclusions, report: &mut Review) {
    let db = root.join("extensions.json");
    let Some(data) = metadata_json(&db,rules,2 * 1024 * 1024) else {
        report.skipped += 1;
        return;
    };
    let Some(addons) = data["addons"].as_array() else { report.skipped += 1; return };
    report.firefox_profiles += 1;
    let prefs = root.join("extension-settings.json");
    let overrides = match metadata_json(&prefs,rules,512 * 1024) {
        Some(raw) => settings(&raw,report),
        None => {
            if !matches!(fs::symlink_metadata(&prefs),Err(e) if e.kind() == ErrorKind::NotFound) {
                report.skipped += 1;
            }
            Default::default()
        }
    };
    if addons.len() > ADDON_LIMIT { report.limited = true; }
    for addon in addons.iter().take(ADDON_LIMIT) {
        if addon["type"].as_str() != Some("extension") || addon["isBuiltin"].as_bool() == Some(true)
            || addon["isSystem"].as_bool() == Some(true)
            || addon["location"].as_str().is_some_and(|s| s.starts_with("app-builtin") || s.starts_with("app-system")) {
            continue;
        }
        let Some(id) = addon["id"].as_str().filter(|v| !v.is_empty() && v.len() <= 256) else {
            report.skipped += 1;
            continue;
        };
        report.firefox_extensions += 1;
        let name = addon["defaultLocale"]["name"].as_str().or_else(||addon["name"].as_str())
            .filter(|n| !n.is_empty() && n.len() <= 256).unwrap_or("Unnamed extension");
        let version = label(addon["version"].as_str().unwrap_or("Unknown version"));
        let perms = &addon["userPermissions"];
        let mut clues = reasons(&serde_json::json!({
            "permissions": &perms["permissions"],
            "host_permissions": &perms["origins"]
        }));
        if let Some(records) = overrides.get(id) { clues.extend_from_slice(records); }
        let location = format!("Firefox · {origin} · {} · {} · {version}",label(leaf(root)),label(id));
        report.record("Extension",name.to_owned(),location,clues,Some(state(addon)));
    }
}

pub(super) fn inspect(local: &Path, roaming: &Path, rules: &Exclusions, report: &mut Review) {
    let mut roots = Vec::new();
    if dirs::data_dir().as_deref() == Some(roaming) {
        roots.push((roaming.to_path_buf(),"Desktop"));
    } else { report.skipped += 1; }
    let mut packages = 2048;
    for package in entries(&local.join("Packages"),rules,report,2048,&mut packages) {
        if leaf(&package).starts_with("Mozilla.Firefox_") {
            roots.push((package.join("LocalCache").join("Roaming"),"Store"));
        }
        if roots.len() > 4 { report.limited = true; break; }
    }
    let mut budget = PROFILE_LIMIT;
    for (base,origin) in roots {
        let dir = base.join("Mozilla").join("Firefox").join("Profiles");
        for profile_dir in entries(&dir,rules,report,PROFILE_LIMIT,&mut budget) {
            profile(&profile_dir,origin,rules,report);
        }
    }
}

#[cfg(test)]
#[path = "../../tests/suite/firefox.rs"]
mod tests;
