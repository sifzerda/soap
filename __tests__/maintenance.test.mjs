import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source=file=>readFileSync(new URL("../installer/"+file,import.meta.url),"utf8").replaceAll("\r","");
const script=source("Suite.nsi");
const policy=source("Maintenance.nsh");
test("three recognised editions have the expected binary names",()=>{
    assert.deepEqual([...policy.matchAll(/!insertmacro DetectSoap "([^"]+)" "([^"]+)"/g)].map(m=>m.slice(1)),[
        ["Soap Shield","soap.exe"],["Soap Spritz","spritz.exe"],["Soap","soap.exe"]
    ]);
    assert.match(policy,/UnselectSection \$\{SEC_SHIELD\}/);
    assert.match(policy,/SelectSection \$\{SEC_SPRITZ\}/);
});
test("review, recheck and verification surround the bundled installer",()=>{
    assert.match(script,/Function ValidateChoices[\s\S]*Call ReviewEdition\s+FunctionEnd/);
    const steps=["Call CheckEdition","!insertmacro InstallApp Combined","!insertmacro InstallApp Shield","!insertmacro InstallApp Spritz","Call VerifyEdition","Call InstallOptionalClam"];
    let index=-1;
    for (const step of steps) { assert.ok(script.indexOf(step)>index); index=script.indexOf(step); }
    assert.match(policy,/\$CurrentEdition != \$ReviewedEdition/);
    assert.match(policy,/\$InstalledVersion != \$ReviewedVersion/);
    assert.match(policy,/\$CurrentEdition != \$RequestedEdition/);
    assert.match(policy,/IfSilent blocked/);
});
test("component changes open Windows settings without running registered commands or removing data",()=>{
    assert.deepEqual(policy.match(/^\s*Exec.*$/gm)?.map(x=>x.trim()),['ExecShell "open" "ms-settings:appsfeatures"']);
    assert.doesNotMatch(policy,/^\s*(?:Delete|RMDir|WriteReg|Rename|CopyFiles)/mi);
    assert.doesNotMatch(script+policy,/\/DELETEAPPDATA/i);
    assert.match(policy,/CreateMutexW/);
    assert.match(policy,/SetRegView 64/);
    assert.match(policy,/SetRegView 32/);
});
