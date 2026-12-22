use super::*;
use serde_json::json;

#[test]
fn exact_name_indicators_do_not_match_substrings() {
    for name in ["WebCake 1.2","YONTOO","Ask.com Toolbar","Ask Toolbar"] {
        assert!(lookup(name,"Application").is_some());
    }
    for name in ["WebCake Studio","Ask","Task Toolbar","Yontoo removal guide","WebCake2"] {
        assert!(lookup(name,"Application").is_none());
    }
}

#[test]
fn broad_access_alone_is_insufficient() {
    assert!(reasons(&json!({"host_permissions":["<all_urls>"],"optional_permissions":["history"]})).is_empty());
    assert!(reasons(&json!({"permissions":["cookies"],"host_permissions":["https://example.org/*"]})).is_empty());
    let clues = reasons(&json!({
        "permissions":["cookies","history","proxy"],
        "content_scripts":[{"matches":["*://*/*"]}],
        "chrome_url_overrides":{"newtab":"local.html"},
        "chrome_settings_overrides":{"search_provider":{"name":"test"},"homepage":"https://example.org"}
    }));
    assert_eq!(clues.len(),5);
}

#[test]
fn manifest_review_respects_limits_and_exclusions() {
    let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let folder = root.join("Google/Chrome/User Data/Default/Extensions").join("a".repeat(32)).join("1.0_0");
    fs::create_dir_all(&folder).unwrap();
    let file = folder.join("manifest.json");
    let data = br#"{"name":"Example","version":"1.0","permissions":["proxy"]}"#;
    fs::write(&file,data).unwrap();
    let mut result = Review::default();
    extensions(&root,&Exclusions::default(),&mut result);
    assert_eq!(result.items.len(),1);
    assert_eq!(result.manifests,1);
    let rules = Exclusions::compile(vec![Rule::Extension("json".into())]).unwrap();
    assert!(manifest(&file,&rules).is_none());
    assert_eq!(fs::read(&file).unwrap().as_slice(),data);
    fs::write(&file,vec![b' '; 256*1024+1]).unwrap();
    assert!(manifest(&file,&Exclusions::default()).is_none());
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn catalogue_aliases_respect_scope_and_versions() {
    let db = CATALOGUE.as_ref().unwrap();
    assert_eq!(db.entries.len(),20);
    for rule in &db.entries {
        for alias in &rule.names {
            for kind in ["Application","Extension","Policy"] {
                let expected = if kind != "Policy" && (rule.scope == "Both" || rule.scope == kind) {
                    Some(rule.id.as_str())
                } else { None };
                assert_eq!(lookup(alias,kind),expected);
                assert_eq!(lookup(&format!("{} 10.2.0.3",alias.to_uppercase()),kind),expected);
                for tail in [" 1..2"," 1."," 1.2.3.4.5"," 10 beta"," Removal Guide","-installer"] {
                    assert_eq!(lookup(&format!("{alias}{tail}"),kind),None);
                }
            }
        }
    }
}

#[test]
fn catalogue_and_manifest_clues_share_one_finding() {
    let mut report = Review::default();
    report.add("Extension","WebCake".into(),"Profile 1".into(),vec!["Proxy"]);
    report.add("Policy","WebCake".into(),"Chrome".into(),vec!["Managed"]);
    report.add("Application","Other".into(),"User".into(),vec![]);
    assert_eq!(report.items.len(),2);
    assert_eq!(report.items[0].evidence.len(),2);
    assert_eq!(report.items[0].indicator,Some("P001"));
    assert_eq!(report.items[1].indicator,None);
}
