import "./editionPolicy.test.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {privatePath,npmMetadata,cargoMetadata} from "../scripts/security-policy.mjs";
const json = path => JSON.parse(readFileSync(path,"utf8"));
const shield = json("src-tauri/tauri.conf.json");
const both = json("src-tauri/combined.conf.json");
const tools = json("spritz/src-tauri/tauri.conf.json");
const events = ["core:event:allow-listen","core:event:allow-unlisten"];

for (const [name,dir,settings,id,permissions] of [
    ["Shield","src-tauri",shield.app.security,"default",[...events,"soap-ui"]],
    ["Combined","src-tauri",both.app.security,"combined-tools",[...events,"combined-tools-ui"]],
    ["Spritz","spritz/src-tauri",tools.app.security,"default",["spritz-ui"]]
]) test(name+" capability stays local to main with reviewed permissions",()=>{
    const cap=json(dir+"/capabilities/"+id+".json");
    assert.deepEqual(settings.capabilities,[id]);
    assert.equal(cap.identifier,id);
    assert.equal(cap.local,true);
    assert.deepEqual(cap.windows,["main"]);
    assert.equal(cap.remote,undefined);
    assert.equal(cap.webviews,undefined);
    assert.deepEqual([...cap.permissions].sort(),[...permissions,"dialog:allow-open"].sort());
});
test("combined edition inherits current CSP and updater key",()=>{
    assert.deepEqual(Object.keys(both.app.security),["capabilities"]);
    assert.deepEqual(Object.keys(both.plugins.updater),["endpoints"]);
    assert.equal(both.app.windows,undefined);
    for (const config of [shield,tools]) {
        assert.equal(config.app.windows.length,1);
        assert.equal(config.app.windows[0].dragDropEnabled,false);
        assert.equal(config.app.security.dangerousDisableAssetCspModification ?? false,false);
        assert.equal(config.app.security.assetProtocol?.enable ?? false,false);
    }
});
for (const [file,optional] of [["shield/recovery",["management"]],["spritz/privacy-extension",["history","downloads","browsingData"]]])
test(file+" keeps browser permissions optional and scoped",()=>{
    const manifest=json(file+"/manifest.json");
    assert.equal(manifest.incognito,"not_allowed");
    assert.deepEqual(manifest.optional_permissions,optional);
    for (const key of ["permissions","host_permissions","optional_host_permissions","content_scripts","externally_connectable"])
        assert.equal(manifest[key],undefined);
    assert.equal(manifest.content_security_policy.extension_pages,"default-src 'none'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'");
});
test("private filenames exclude public key and environment template",()=>{
    for (const f of [".env","a/.ENV.release","a\\soap.KEY","x.pfx","history.db-wal","data.sqlite3"]) assert.ok(privatePath(f));
    for (const f of ["a/soap.key.pub",".env.example","Cargo.lock","tests/database.rs"]) assert.ok(!privatePath(f));
});
test("npm inventory requires integrity metadata and bundled parent",()=>{
    const row={resolved:"https://registry.npmjs.org/example/-/example.tgz",integrity:"sha512-"+Buffer.alloc(64).toString("base64")};
    const packages={"":{},"node_modules/example":row,"node_modules/example/node_modules/b":{inBundle:true}};
    assert.deepEqual(npmMetadata({packages}),{registry:1,bundled:1});
    delete row.integrity;
    assert.throws(()=>npmMetadata({packages}));
    delete packages["node_modules/example"];
    assert.throws(()=>npmMetadata({packages}));
});
test("Cargo inventory supports CRLF and requires registry checksums",()=>{
    const prefix='[[package]]\r\nname = "demo"\r\nsource = "registry+https://github.com/rust-lang/crates.io-index"\r\n';
    assert.throws(()=>cargoMetadata(prefix));
    assert.equal(cargoMetadata(prefix+'checksum = "'+"a".repeat(64)+'"\r\n'),1);
});

import "./edition-manifest.test.mjs";
