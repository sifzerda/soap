import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../src-tauri/" + file, import.meta.url), "utf8");
const app = JSON.parse(read("tauri.conf.json")).app;

test("Soap and Spritz have separate commands and identities", () => {
    const [soap] = JSON.parse(read("permissions/soap.json")).permission;
    for (const cmd of ["preview_cleanup","recycle_selected","bin_summary", "browser_caches", "developer_usage", "disk_usage", "find_duplicates", "startup_inventory", "startup_settings", "installed_apps", "installed_settings", "uninstall_msi", "review_leftovers"]) assert.ok(!soap.commands.allow.includes(cmd));
    const spritz = file => read("../spritz/src-tauri/" + file);
    const config = JSON.parse(spritz("tauri.conf.json"));
    assert.notEqual(config.identifier, JSON.parse(read("tauri.conf.json")).identifier);
    assert.equal(config.productName, "Soap Spritz");
    assert.deepEqual(config.app.security.csp, app.security.csp);
    const [permission] = JSON.parse(spritz("permissions/spritz.json")).permission;
    assert.deepEqual(permission.commands.allow, ["preview_cleanup", "recycle_selected", "bin_summary", "browser_caches", "developer_usage", "disk_usage", "find_duplicates", "startup_inventory", "startup_settings", "installed_apps", "installed_settings", "uninstall_msi", "review_leftovers"]);
    const cap = JSON.parse(spritz("capabilities/default.json"));
    assert.deepEqual(cap.permissions, ["dialog:allow-open", permission.identifier]);
    assert.deepEqual(cap.windows, ["main"]);
    assert.equal(cap.local, true);
    assert.match(spritz("src/main.rs"), /generate_handler!\[cleanup::preview_cleanup, cleanup::recycle_selected, cleanup::bin_summary, cleanup::browsers::browser_caches, cleanup::developer::developer_usage, cleanup::developer::disk_usage, cleanup::developer::duplicates::find_duplicates, cleanup::startup::startup_inventory, cleanup::startup::startup_settings, cleanup::installed::installed_apps, cleanup::installed::installed_settings, cleanup::installed::uninstall_msi, cleanup::browsers::leftovers::review_leftovers\]/);
    assert.doesNotMatch(spritz("Cargo.toml"), /soap_lib|yara-x|tauri-plugin-updater/);
});
test("suite setup offers single module editions", () => {
    const setup = read("../installer/Suite.nsi");
    assert.equal(JSON.parse(read("tauri.windows.conf.json")).productName, "Soap Shield");
    assert.match(setup, /^Name "Soap"$/m);
    assert.match(setup, /Section "Shield .*SEC_SHIELD/);
    assert.match(setup, /Section \/o "Spritz .*SEC_SPRITZ/);
    assert.match(setup, /MUI_PAGE_CUSTOMFUNCTION_LEAVE ValidateChoices/);
    assert.match(setup, /!insertmacro InstallApp Shield/);
    assert.match(setup, /!insertmacro InstallApp Spritz/);
});

import { selectedIndices, confirmationText } from "../src/utils/cleanup.ts";
test("Spritz confirmation uses original preview indices including hidden selections", () => {
    const rows = ["a","b","c"].map(name => ({name,bytes:1}));
    const chosen = new Set(["c","a","unknown"]);
    const indices = selectedIndices(rows, chosen);
    assert.deepEqual(indices,[0,2]);
    assert.equal(confirmationText(indices.length),"RECYCLE 2");
    assert.deepEqual(selectedIndices(rows, new Set()),[]);
});

test("combined Soap has one window capability and both command sets with edition-specific updates", () => {
    const cfg = JSON.parse(read("combined.conf.json"));
    assert.equal(cfg.productName, "Soap");
    assert.deepEqual(cfg.app.security.capabilities, ["combined-tools"]);
    const cap = JSON.parse(read("capabilities/combined-tools.json"));
    assert.deepEqual(cap.windows, ["main"]);
    assert.ok(cap.local && !cap.remote && cap.permissions.includes("combined-tools-ui"));
    const allowed = file => JSON.parse(read(file)).permission[0].commands.allow;
    const expected = [...allowed("permissions/soap.json"), ...allowed("../spritz/src-tauri/permissions/spritz.json")].sort();
    assert.deepEqual(allowed("permissions/combined-tools.json").sort(), expected);
    const actual = read("src/lib.rs").split("generate_handler![")[2].split("]")[0].split(",").map(x=>x.trim().split("::").pop()).filter(Boolean);
    assert.deepEqual(actual.sort(), expected);
    const manifest = read("build.rs").split(".commands(&[")[2].split("]")[0];
    assert.deepEqual([...manifest.matchAll(/"(\w+)"/g)].map(m=>m[1]).sort(), expected);
});
test("both choices route to a single Soap installer", () => {
    const setup = read("../installer/Suite.nsi");
    assert.match(setup,/SEC_SHIELD\}\s+\$\{AndIf\} .*SEC_SPRITZ\}\s+!insertmacro InstallApp Combined\s+\$\{ElseIf\}/);
    assert.deepEqual([...setup.matchAll(/!insertmacro InstallApp (\w+)/g)].map(m=>m[1]),["Combined","Shield","Spritz"]);
    assert.equal(setup.match(/ExecWait/g)?.length,1);
});

import { filterStartup } from "../spritz/startupFilter.ts";
test("startup results keep unknown targets separate and preserve the original entries", () => {
    const rows = [{name:"First",source:"User",path:null,publisher:null,state:"Unknown"},
        {name:"Second",source:"Machine",path:"C:\\App.exe",publisher:"Acme",state:"Missing"}];
    assert.deepEqual(filterStartup(rows," acMe ","Missing"), [rows[1]]);
    assert.deepEqual(filterStartup(rows,"","Unknown"), [rows[0]]);
    assert.deepEqual(filterStartup(rows,"First","Missing"), []);
    assert.equal(rows.length,2);
});

import { dateLabel, programs } from "../spritz/installedFilter.ts";
test("installed app sorting keeps missing values last and filters by scope", () => {
    const a = {name:"A",publisher:"Acme",version:"1",bytes:null,date:"",scope:"Current user"};
    const b = {...a,name:"B",bytes:2048,date:"20240101",scope:"All users"};
    const items = [a,b];
    for (const by of ["size","date"]) assert.deepEqual(programs(items,"","",by),[b,a]);
    assert.deepEqual(programs(items," ACME ","All users","name"),[b]);
    assert.deepEqual(items,[a,b]);
    assert.equal(dateLabel("20240229"),"2024-02-29");
    assert.equal(dateLabel("20230229"),"");
    assert.equal(dateLabel("2024-01-01"),"");
});

import "./privacy.test.mjs";
