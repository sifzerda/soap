use super::*;

#[test]
fn locations_are_whole_folders_and_missing_is_distinct() {
    let path = Some(r"C:\Users\demo\Downloads\a.exe");
    assert_eq!(assess("Entry",path,"Found").1.len(),1);
    assert_eq!(assess("Entry",path,"Missing").1.len(),1);
    assert!(assess("Entry",path,"Unknown").1.is_empty());
    assert!(assess("Entry",Some(r"C:\Templates\DownloadsOld\a.exe"),"Found").1.is_empty());
    assert_eq!(assess("Entry",Some(r"C:\TMP\a.exe"),"Found").1.len(),1);
    assert!(assess("Link",None,"Unknown").1.is_empty());
}

#[test]
fn catalogue_checks_both_task_name_and_executable() {
    assert_eq!(assess(r"\Vendor\WebCake",None,"Unknown").0,Some("P001"));
    assert_eq!(assess("Entry",Some(r"C:\Tools\WebCake.exe"),"Found").0,Some("P001"));
    assert!(assess("WebCake Removal Guide",None,"Unknown").0.is_none());
}

#[cfg(windows)]
#[test]
fn scheduled_paths_discard_ambiguous_or_remote_targets() {
    assert_eq!(target(r"C:\Program Files\Example\App.exe").as_deref(),Some(r"C:\Program Files\Example\App.exe"));
    for raw in [r#""C:\Example.exe" --key secret"#,r"\\server\shared\app.exe",r"file.cmd",r"%USERPROFILE%\thing.exe"] {
        assert!(target(raw).is_none());
    }
}

#[test]
fn scheduler_response_keeps_disabled_state_and_action_count() {
    let batch: Tasks = serde_json::from_str(r#"{"tasks":1,"items":[{"name":"Example","target":"thing.exe","enabled":false}],"partial":true,"unsupported":2}"#).unwrap();
    assert!(batch.partial);
    assert!(!batch.items[0].enabled);
    assert_eq!(batch.unsupported,2);
    assert_eq!(batch.tasks,1);
}
