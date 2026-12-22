import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setupStep } from "../src/utils/clamSetup.ts";
import { plan } from "../scripts/archive-profile.mjs";

const base = { daemon:true, updater:true, issues:[], missing:[] };
const online = { managedPid:5, running:true, starting:false, databaseVersion:"15" };
const stopped = { ...online, managedPid:null, running:false };
const now = 1700000000000;
const defs = { missing:[], invalid:[], daily:15, built:now };
const step = (s=base, state=online, info=defs, enabled=true) => setupStep(s,state,info,enabled,now);

test("setup distinguishes installation, repair and creation", () => {
    assert.equal(step({...base, daemon:false}, stopped), "Install ClamAV");
    assert.equal(step({...base, updater:false}, stopped), "Install ClamAV");
    assert.equal(step({...base, missing:["logs/"]}, stopped), "Create configuration");
    assert.equal(step({...base, issues:["bad"], missing:["logs/"]}, stopped), "Review configuration");
});
test("external and starting engines are distinct from managed readiness", () => {
    assert.equal(step(base,null), "Checking engine");
    assert.equal(step({...base, daemon:false},{...online,managedPid:null}), "External engine");
    assert.equal(step(base,{...online,starting:true}), "Starting");
    assert.equal(step(base,{...online,running:false}), "Engine unresponsive");
    assert.equal(step(base,stopped), "Start engine");
});
test("requires matching database versions and enabled scans", () => {
    assert.equal(step(), "Ready");
    assert.equal(step(base,online,defs,false), "Scanning disabled");
    assert.equal(step(base,online,{...defs,daily:16}), "Database mismatch");
    assert.equal(step(base,online,null), "Check definitions");
});
test("missing, invalid and stale databases have separate next actions", () => {
    for (const data of [{invalid:["main.cvd"]},{missing:["bytecode"]},{daily:null}])
        assert.equal(step(base,stopped,{...defs,...data}),"Update definitions");
    assert.equal(step(base,stopped,{...defs,built:now-73*3600000}),"Check for updates");
});
test("generated managed configuration agrees with the archive profile", () => {
    const code = readFileSync(new URL("../src-tauri/src/clamav/setup.rs", import.meta.url),"utf8");
    const template = code.match(/"\{common\}(TCPAddr.*?)LogFile/)[1].replaceAll("\\n","\n");
    assert.deepEqual(plan(template).changes,[]);
});

import { installationState, definitionIssues } from "../src/utils/clamSetup.ts";

test("never treat a one-binary installation as a fresh installation",()=>{
    assert.equal(installationState(base),"installed");
    assert.equal(installationState({...base,daemon:false,updater:false}),"missing");
    for (const field of ["daemon","updater"]) assert.equal(installationState({...base,[field]:false}),"partial");
});
test("definition guidance identifies both missing and unreadable databases",()=>{
    assert.deepEqual(definitionIssues(defs),[]);
    assert.deepEqual(definitionIssues({...defs,missing:["main"],invalid:["daily.cld"]}),
        ["Missing databases · main","Unreadable databases · daily.cld"]);
    assert.deepEqual(definitionIssues({...defs,daily:null}),["Daily database version unavailable."]);
});
const suiteFile = name => readFileSync(new URL("../installer/"+name,import.meta.url),"utf8").replaceAll("\r","");
test("ClamAV requires explicit selection and Shield after the Soap install",()=>{
    const suite=suiteFile("Suite.nsi");
    assert.match(suite,/Section \/o "ClamAV .*SEC_CLAM/);
    assert.match(suite,/SEC_SHIELD\}\s+\$\{AndIf\} .*SEC_CLAM\}\s+Call InstallOptionalClam/);
    assert.match(suite,/SEC_CLAM\}\s+\$\{AndIfNot\} .*SEC_SHIELD\}\s+MessageBox[^\n]+\s+Abort/);
    assert.equal(suite.match(/Call InstallOptionalClam/g)?.length,1);
    assert.ok(suite.indexOf("Call InstallOptionalClam")>suite.indexOf("!insertmacro InstallApp Spritz"));
});
test("installer uses an interactive exact package without forcing upgrades",()=>{
    const script=suiteFile("ClamAV.nsh");
    assert.match(script,/IfSilent done/);
    assert.match(script,/ExecWait .*WindowsApps\\winget\.exe" install --id Cisco\.ClamAV --exact --source winget --interactive --no-upgrade/);
    assert.doesNotMatch(script,/--silent|--force|--accept-|--ignore-security|\bDelete\b|\bRMDir\b/i);
    assert.match(script,/clamd\.exe" daemon\s+IfFileExists .*freshclam\.exe" partial/);
    assert.match(script,/daemon:\s+IfFileExists .*freshclam\.exe" present partial/);
});

import "./maintenance.test.mjs";
