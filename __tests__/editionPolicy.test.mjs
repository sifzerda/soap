import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkEditions} from "../scripts/edition-policy.mjs";
import {privatePath} from "../scripts/security-policy.mjs";

const read = file => JSON.parse(readFileSync(file,"utf8"));
test("all installed editions match the independent command lists",()=>checkEditions(read));
for (const [file,change] of [
    ["src-tauri/permissions/soap.json",v=>v.permission[0].commands.allow.push("unreviewed")],
    ["src-tauri/permissions/combined-tools.json",v=>v.permission[0].commands.allow.push("start_scan")],
    ["spritz/src-tauri/permissions/spritz.json",v=>v.permission[0].commands.allow.push("schedule_task")],
    ["src-tauri/tauri.conf.json",v=>v.app.security.csp["connect-src"]="*"],
    ["src-tauri/tauri.conf.json",v=>v.plugins.updater.dangerousAcceptInvalidCerts=true],
    ["src-tauri/combined.conf.json",v=>v.plugins.updater.endpoints=[]],
    ["spritz/src-tauri/tauri.conf.json",v=>v.app.windows[0].url="https://example.invalid/"]
]) test("reject unexpected change in "+file+" "+change.toString().split("=>")[1].split("=")[0],()=>{
    assert.throws(()=>checkEditions(path=>{
        const config=read(path);
        if(path===file) change(config);
        return config;
    }),assert.AssertionError);
});
test("private backup and SQLite sidecar filenames are caught",()=>{
    for(const path of ["data.sqlite-wal","data.sqlite3-shm","SOAP.KEY.bak","soap-12345678-1234-1234-1234-123456789012.partial"]) assert.ok(privatePath(path));
    assert.equal(privatePath("soap.key.pub"),false);
});
