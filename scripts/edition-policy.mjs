import assert from "node:assert/strict";
const shield = [
    "background_settings",
    "cancel_scan",
    "control_engine",
    "definition_status",
    "explorer_menu",
    "get_clamav_status",
    "get_scan_history",
    "get_scan_report",
    "history_maintenance",
    "inspect_clamav_setup",
    "list_quarantine",
    "pause_scan",
    "prepare_clamav",
    "quarantine_file",
    "removal_history",
    "remove_quarantined",
    "restore_file",
    "resume_scan",
    "reveal_finding",
    "review_adware",
    "review_launches",
    "review_network",
    "scan_cache",
    "schedule_task",
    "send_notice",
    "set_engine_idle",
    "soap_update",
    "start_scan",
    "take_explorer_request",
    "update_definitions",
    "validate_yara",
    "verify_definitions",
    "verify_quarantined"
];
const spritz = [
    "bin_summary",
    "browser_caches",
    "developer_usage",
    "disk_usage",
    "find_duplicates",
    "installed_apps",
    "installed_settings",
    "preview_cleanup",
    "recycle_selected",
    "review_leftovers",
    "startup_inventory",
    "startup_settings",
    "uninstall_msi"
];
const production = {
    "default-src": "'none'",
    "script-src": "'self'",
    "style-src": "'self'",
    "img-src": "'self'",
    "connect-src": "ipc: http://ipc.localhost",
    "base-uri": "'none'",
    "form-action": "'none'",
    "object-src": "'none'",
    "frame-src": "'none'",
    "worker-src": "'none'"
};

export function checkEditions(read) {
    const root = "src-tauri/";
    const base = read(root+"tauri.conf.json");
    const combined = read(root+"combined.conf.json");
    const tools = read("spritz/"+root+"tauri.conf.json");
    for (const [file,id,commands] of [
        [root+"permissions/soap.json","soap-ui",shield],
        ["spritz/"+root+"permissions/spritz.json","spritz-ui",spritz],
        [root+"permissions/combined-tools.json","combined-tools-ui",[...shield,...spritz]]
    ]) {
        const rules = read(file).permission;
        assert.equal(rules.length,1,file);
        assert.equal(rules[0].identifier,id,file);
        assert.deepEqual([...rules[0].commands.allow].sort(),[...commands].sort(),file+" requires IPC review");
    }
    for (const config of [base,tools]) {
        assert.deepEqual(config.app.security.csp,production,"Unexpected production content policy");
        assert.equal(config.app.withGlobalTauri ?? false,false);
        assert.equal(config.app.windows.length,1);
        const window = config.app.windows[0];
        assert.equal(window.label ?? "main","main");
        assert.ok(["index.html","/"].includes(window.url ?? "index.html"),"Review startup window URL");
    }
    assert.deepEqual(combined.app,{security:{capabilities:["combined-tools"]}});
    const prefix = "https://github.com/sifzerda/soap/releases/latest/download/";
    assert.deepEqual(base.plugins.updater.endpoints,[prefix+"latest.json"]);
    assert.deepEqual(combined.plugins.updater,{endpoints:[prefix+"latest-combined.json"]});
    assert.equal(tools.plugins?.updater,undefined);
    for (const flag of ["dangerousInsecureTransportProtocol","dangerousAcceptInvalidCerts","dangerousAcceptInvalidHostnames"]) {
        assert.equal(base.plugins.updater[flag] ?? false,false,"Review updater transport settings");
    }
}
