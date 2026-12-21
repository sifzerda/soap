import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../src-tauri/" + file, import.meta.url), "utf8");
const app = JSON.parse(read("tauri.conf.json")).app;

test("Soap and Spritz have separate commands and identities", () => {
    const [soap] = JSON.parse(read("permissions/soap.json")).permission;
    for (const cmd of ["preview_cleanup","recycle_selected","bin_summary", "browser_caches"]) assert.ok(!soap.commands.allow.includes(cmd));
    const spritz = file => read("../spritz/src-tauri/" + file);
    const config = JSON.parse(spritz("tauri.conf.json"));
    assert.notEqual(config.identifier, JSON.parse(read("tauri.conf.json")).identifier);
    assert.equal(config.productName, "Soap Spritz");
    assert.deepEqual(config.app.security.csp, app.security.csp);
    const [permission] = JSON.parse(spritz("permissions/spritz.json")).permission;
    assert.deepEqual(permission.commands.allow, ["preview_cleanup", "recycle_selected", "bin_summary", "browser_caches"]);
    const cap = JSON.parse(spritz("capabilities/default.json"));
    assert.deepEqual(cap.permissions, ["dialog:allow-open", permission.identifier]);
    assert.deepEqual(cap.windows, ["main"]);
    assert.equal(cap.local, true);
    assert.match(spritz("src/main.rs"), /generate_handler!\[cleanup::preview_cleanup, cleanup::recycle_selected, cleanup::bin_summary, cleanup::browsers::browser_caches\]/);
    assert.doesNotMatch(spritz("Cargo.toml"), /soap_lib|yara-x|tauri-plugin-updater/);
});
test("suite setup offers both independent installers", () => {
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
