use super::*;
use serde_json::json;

#[test]
fn saved_state_separates_disabled_from_inactive() {
    assert_eq!(state(&json!({"active":true})),"Active");
    assert_eq!(state(&json!({"active":false})),"Inactive");
    assert_eq!(state(&json!({"active":true,"userDisabled":true})),"Disabled");
    assert_eq!(state(&json!({"appDisabled":true})),"Disabled");
    assert_eq!(state(&json!({})),"Unknown");
}

#[test]
fn correlate_by_id_without_exposing_settings_or_optional_grants() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(&dir).unwrap();
    let data = json!({"addons":[
        {"type":"extension","id":"a","active":true,"defaultLocale":{"name":"Ask Toolbar"},
         "userPermissions":{"permissions":["cookies"],"origins":["<all_urls>"]}},
        {"type":"extension","id":"b","active":false,"optionalPermissions":{"permissions":["proxy"]}},
        {"type":"extension","id":"c","userDisabled":true,"userPermissions":{"permissions":["proxy"]}},
        {"type":"theme","id":"d","name":"WebCake"},
        {"type":"extension","id":"e","isBuiltin":true,"name":"WebCake"}
    ]});
    let prefs = json!({"prefs":{"homepage_override":{"precedenceList":[
        {"id":"a","enabled":true,"value":"private-url"},
        {"id":"b","enabled":false,"value":"private-url"}]}}});
    let db = dir.join("extensions.json");
    fs::write(&db,data.to_string()).unwrap();
    fs::write(dir.join("extension-settings.json"),prefs.to_string()).unwrap();
    let mut report = Review::default();
    profile(&dir,"Desktop",&Exclusions::default(),&mut report);
    assert_eq!(report.firefox_extensions,3);
    assert_eq!(report.firefox_profiles,1);
    assert_eq!(report.items.len(),2);
    assert_eq!(report.items[0].indicator,Some("P003"));
    assert_eq!(report.items[0].evidence.len(),3);
    assert_eq!(report.items[1].firefox,Some("Disabled"));
    assert!(!serde_json::to_string(&report).unwrap().contains("private-url"));
    assert_eq!(fs::read_to_string(&db).unwrap(),data.to_string());
    let rules = Exclusions::compile(vec![Rule::Extension("json".into())]).unwrap();
    let mut excluded = Review::default();
    profile(&dir,"Store",&rules,&mut excluded);
    assert_eq!(excluded.skipped,1);
    assert!(excluded.items.is_empty());
    fs::write(&db,b"{invalid").unwrap();
    profile(&dir,"Store",&Exclusions::default(),&mut excluded);
    assert_eq!(excluded.skipped,2);
    fs::remove_dir_all(dir).unwrap();
}
