use super::{adware, exclusions::{Exclusions, Rule}};
use crate::error::{blocking, maintenance, AppError, AppResult};
use serde::Serialize;
use std::net::IpAddr;

#[derive(Serialize)]
struct Setting {
    group: &'static str,
    scope: String,
    field: &'static str,
    value: String,
    note: &'static str,
    review: bool,
}

#[derive(Default, Serialize)]
pub struct NetworkReport {
    rows: Vec<Setting>,
    skipped: usize,
    limited: bool,
}

impl NetworkReport {
    fn push(&mut self, group: &'static str, scope: &str, field: &'static str, value: String,
            note: &'static str, review: bool) {
        if self.rows.len() >= 512 { self.limited = true; return; }
        self.rows.push(Setting {group,scope:scope.to_owned(),field,value,note,review});
    }

    fn endpoint(&mut self, group: &'static str, scope: &str, field: &'static str, raw: &str, proxy: bool) {
        let Some((value,warning)) = destination(raw,proxy) else {
            self.push(group,scope,field,"Destination withheld".into(),
                "Unrecognised or non-web destination. Check the setting at its source.",true);
            return;
        };
        let note = warning.unwrap_or(if proxy { "Check that this proxy is expected." }
            else { "Verify the configured destination with your browser or administrator." });
        self.push(group,scope,field,value,note,warning.is_some() || proxy);
    }

    fn proxy(&mut self, scope: &str, raw: &str) {
        if raw.contains('@') {
            self.push("Proxy",scope,"Proxy server","Destination withheld".into(),
                "Possible embedded credentials. Verify the saved proxy locally.",true);
            return;
        }
        for (i,part) in raw.split(';').map(str::trim).filter(|p| !p.is_empty()).enumerate() {
            if i >= 12 { self.limited = true; break; }
            let (field,server) = match part.split_once('=') {
                Some((name,rest)) if name.eq_ignore_ascii_case("http") => ("HTTP proxy",rest),
                Some((name,rest)) if name.eq_ignore_ascii_case("https") => ("HTTPS proxy",rest),
                Some((name,rest)) if name.eq_ignore_ascii_case("socks") => ("SOCKS proxy",rest),
                Some((name,rest)) if name.eq_ignore_ascii_case("ftp") => ("FTP proxy",rest),
                _ => ("Proxy server",part),
            };
            self.endpoint("Proxy",scope,field,server,true);
        }
    }

    fn dns(&mut self, scope:&str, field:&'static str, value:&str) {
        for (i,part) in value.split(|c:char| c.is_whitespace() || matches!(c,','|';')).filter(|s| !s.is_empty()).enumerate() {
            if i >= 16 { self.limited = true; break; }
            let Ok(ip) = part.parse::<IpAddr>() else { self.skipped += 1; continue };
            let (note,review) = if ip.is_loopback() {
                ("Local resolver. Verify that a DNS filter or VPN is expected.",true)
            } else if ip.is_unspecified() || ip.is_multicast() {
                ("Unusual resolver address. Check the adapter configuration.",true)
            } else {
                ("Saved resolver address. This adapter may be inactive.",false)
            };
            self.push("DNS",scope,field,ip.to_string(),note,review);
        }
    }

    fn hosts(&mut self, text: &str) {
        const SEARCH: &[&str] = &["google.com","www.google.com","google.com.au","www.google.com.au",
            "bing.com","www.bing.com","duckduckgo.com","www.duckduckgo.com","search.yahoo.com",
            "search.brave.com","ecosia.org","www.ecosia.org"];
        for (i,line) in text.trim_start_matches('\u{feff}').lines().enumerate() {
            if i >= 20_000 || self.rows.len() >= 512 { self.limited = true; break; }
            let mut words = line.split('#').next().unwrap_or_default().split_whitespace();
            let Some(ip) = words.next().and_then(|s| s.parse::<IpAddr>().ok()) else { continue };
            for host in words {
                let Some(&domain) = SEARCH.iter().find(|d| d.eq_ignore_ascii_case(host.trim_end_matches('.'))) else { continue };
                let note = if ip.is_loopback() || ip.is_unspecified() {
                    "Local mapping may block or filter this search site. Check whether it is intentional."
                } else {
                    "A local mapping can redirect this search domain. Verify its purpose."
                };
                self.push("Hosts","Windows",domain,ip.to_string(),note,true);
            }
        }
    }
}

fn destination(raw:&str, proxy:bool) -> Option<(String,Option<&'static str>)> {
    let raw=raw.trim();
    if raw.is_empty() || raw.len()>8192 || raw.contains('\\') || raw.chars().any(char::is_control) { return None; }
    let bare = proxy && !raw.contains("://");
    if bare && raw.contains(['/', '?', '#', '=']) { return None; }
    let url = if bare { tauri::Url::parse(&format!("http://{raw}")) } else { tauri::Url::parse(raw) }.ok()?;
    if !(matches!(url.scheme(),"https"|"http") || proxy && matches!(url.scheme(),"socks"|"socks4"|"socks5")) { return None; }
    let host = url.host_str()?;
    if host.len()>253 || host.contains(['%','@','{','}']) { return None; }
    let mut value = if bare { host.to_owned() } else { format!("{}://{host}",url.scheme()) };
    if let Some(port)=url.port() { value.push_str(&format!(":{port}")); }
    else if bare && raw.ends_with(":80") { value.push_str(":80"); }
    let ip = host.trim_matches(['[',']']).parse::<IpAddr>().is_ok();
    let warning = if url.password().is_some() || !url.username().is_empty() {
        Some("Embedded credentials were omitted. Verify this endpoint.")
    } else if !proxy && url.scheme()=="http" {
        Some("This destination uses unencrypted HTTP.")
    } else if !proxy && (ip || host.eq_ignore_ascii_case("localhost")) {
        Some("A direct address or localhost is configured. Check the intended destination.")
    } else if !proxy && url.query_pairs().any(|(k,v)| {
        matches!(k.to_ascii_lowercase().as_str(),"url"|"target"|"redirect"|"redirect_uri"|"dest"|"destination")
            && tauri::Url::parse(&v).ok().is_some_and(|u| u.host_str().is_some_and(|h| h!=host))
    }) {
        Some("A redirect parameter names another host. Verify the search provider.")
    } else { None };
    Some((value,warning))
}

#[cfg(windows)]
mod native {
    use super::*;
    use std::{io::ErrorKind,os::windows::ffi::OsStringExt,path::PathBuf};
    use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;
    use winreg::{RegKey,enums::{HKEY_LOCAL_MACHINE,HKEY_CURRENT_USER}};

    fn optional<T>(report:&mut NetworkReport,result:std::io::Result<T>)->Option<T> {
        match result {
            Ok(v)=>Some(v),
            Err(e)=>{if e.kind()!=ErrorKind::NotFound { report.skipped+=1; } None}
        }
    }

    fn read(report:&mut NetworkReport,key:&RegKey,field:&str)->Option<String> {
        let value=optional(report,key.get_value::<String,_>(field))?;
        if value.len()>16384 { report.limited=true; return None; }
        (!value.trim().is_empty()).then_some(value)
    }

    fn mode(report:&mut NetworkReport,scope:&str,raw:&str) {
        let value = match raw {
            "system"|"direct"|"auto_detect"|"fixed_servers"|"pac_script"=>raw,
            _=>"Unrecognised mode",
        };
        report.push("Proxy",scope,"Browser proxy mode",value.into(),"Saved browser policy. Check whether it is managed.",value!="system");
    }

    fn browser(report:&mut NetworkReport,key:&RegKey,scope:&str) {
        for (field,title) in [("DefaultSearchProviderSearchURL","Search engine"),("HomepageLocation","Homepage"),
            ("NewTabPageLocation","New tab"),("ProxyPacUrl","Proxy configuration script")] {
            if let Some(v)=read(report,key,field) { report.endpoint("Browser",scope,title,&v,false); }
        }
        if let Some(raw)=read(report,key,"ProxyMode") { mode(report,scope,&raw); }
        if let Some(raw)=read(report,key,"ProxyServer") { report.proxy(scope,&raw); }
        if let Some(raw)=read(report,key,"ProxySettings") {
            match serde_json::from_str::<serde_json::Value>(&raw) {
                Ok(v) if v.is_object()=>{
                    if let Some(m)=v["ProxyMode"].as_str() { mode(report,scope,m); }
                    if let Some(s)=v["ProxyServer"].as_str() { report.proxy(scope,s); }
                    if let Some(p)=v["ProxyPacUrl"].as_str() { report.endpoint("Proxy",scope,"Proxy configuration script",p,false); }
                }
                _=>report.skipped+=1,
            }
        }
    }

    fn resolvers(report:&mut NetworkReport,key:&RegKey,scope:&str) {
        for (field,title) in [("NameServer","Configured DNS"),("DhcpNameServer","DHCP DNS")] {
            if let Some(value)=read(report,key,field) { report.dns(scope,title,&value); }
        }
    }

    pub(super) fn collect(report:&mut NetworkReport,rules:&Exclusions) {
        let machine=RegKey::predef(HKEY_LOCAL_MACHINE);
        let user=RegKey::predef(HKEY_CURRENT_USER);
        if let Some(key)=optional(report,user.open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Internet Settings")) {
            let enabled=optional(report,key.get_value::<u32,_>("ProxyEnable"));
            let state=match enabled {Some(0)=>"Disabled",Some(1)=>"Enabled",_=>"Unknown"};
            report.push("Proxy","Current user","Manual proxy",state.into(),"Saved Windows Internet Settings.",false);
            if let Some(raw)=read(report,&key,"ProxyServer") {
                report.proxy(if enabled==Some(0) {"Current user · saved but disabled"} else {"Current user"},&raw);
            }
            if let Some(raw)=read(report,&key,"AutoConfigURL") {
                report.endpoint("Proxy","Current user","Proxy configuration script",&raw,false);
            }
        }
        for (root,scope) in [(&user,"User"),(&machine,"Machine")] {
            for (name,path) in adware::POLICY_ROOTS {
                if let Some(key)=optional(report,root.open_subkey(*path)) {
                    browser(report,&key,&format!("{name} · {scope}"));
                }
            }
        }
        for protocol in ["Tcpip","Tcpip6"] {
            let Some(params)=optional(report,machine.open_subkey(format!(r"SYSTEM\CurrentControlSet\Services\{protocol}\Parameters"))) else {continue};
            resolvers(report,&params,protocol);
            let Some(interfaces)=optional(report,params.open_subkey("Interfaces")) else {continue};
            for (i,entry) in interfaces.enum_keys().take(129).enumerate() {
                if i>=128 { report.limited=true; break; }
                let Some(id)=optional(report,entry) else {continue};
                let Some(adapter)=optional(report,interfaces.open_subkey(&id)) else {continue};
                if id.len()!=38 || !id.starts_with('{') || !id.ends_with('}') ||
                    !id[1..37].bytes().all(|b| b.is_ascii_hexdigit() || b==b'-') { report.skipped+=1; continue; }
                resolvers(report,&adapter,&format!("{protocol} · {id}"));
            }
        }
        let mut buf=[0u16;512];
        // Windows receives the buffer length. Truncated paths are rejected.
        let len=unsafe { GetSystemDirectoryW(buf.as_mut_ptr(),buf.len() as u32) } as usize;
        if len==0 || len>=buf.len() { report.skipped+=1; return; }
        let file=PathBuf::from(std::ffi::OsString::from_wide(&buf[..len])).join(r"drivers\etc\hosts");
        match adware::bounded_file(&file,rules,1024*1024).and_then(|b|String::from_utf8(b).ok()) {
            Some(data)=>report.hosts(&data),
            None=>report.skipped+=1,
        }
    }
}

#[tauri::command]
pub async fn review_network(exclusions:Vec<Rule>)->AppResult<NetworkReport> {
    #[cfg(windows)]
    {
        blocking(move||{
            let _guard=maintenance("Finish your scan or maintenance before reviewing settings.")?;
            let rules=Exclusions::compile(exclusions).map_err(AppError::Invalid)?;
            let mut report=NetworkReport::default();
            native::collect(&mut report,&rules);
            report.rows.sort_by_key(|r| !r.review);
            Ok(report)
        }).await
    }
    #[cfg(not(windows))]
    { let _=exclusions; Err(AppError::Invalid("Network settings review requires Windows.")) }
}

#[cfg(test)]
#[path = "../../tests/suite/network.rs"]
mod tests;
