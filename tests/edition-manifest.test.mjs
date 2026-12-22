import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const encode = value => Buffer.from(value).toString("base64");
const sig = encode("untrusted comment: fixture\nexample");
import {releaseManifest, editions} from "../scripts/edition-manifest.mjs";
const packet=(length,id)=>encode(Buffer.concat([Buffer.from("Ed"),Buffer.alloc(8,id),Buffer.alloc(length-10)]));
const signingKey=encode("untrusted comment: public\n"+packet(42,3));
const signed=encode("untrusted comment: test\n"+packet(74,3)+"\ntrusted comment: fixture\n"+encode(Buffer.alloc(64)));
test("each edition checks its own release feed and downloads its own installer",()=>{
    const rust=readFileSync("src-tauri/src/updates.rs","utf8");
    for (const row of editions) {
        const data=releaseManifest("1.2.3",signed,row.id," Fixed scanning ",signingKey);
        const config=JSON.parse(readFileSync("src-tauri/"+(row.id==="shield"?"tauri":"combined")+".conf.json","utf8"));
        assert.deepEqual(config.plugins.updater.endpoints,["https://github.com/sifzerda/soap/releases/latest/download/"+row.feed]);
        assert.equal(data.notes,"Fixed scanning");
        assert.equal(data.platforms["windows-x86_64"].url,"https://github.com/sifzerda/soap/releases/download/v1.2.3/"+row.asset);
        assert.ok(rust.includes('"'+row.asset+'"'));
    }
    assert.match(rust,/signature != update.signature/);
    assert.equal(new Set(editions.map(e=>e.asset)).size,2);
});
test("release staging rejects mismatched key IDs, malformed packets, unknown editions and missing notes",()=>{
    const wrong=encode("untrusted comment: public\n"+packet(42,4));
    for(const args of [[signed,"combined","fix",wrong],[sig,"shield","fix",signingKey],[signed,"spritz","fix",signingKey],
        [signed,"combined"," ",signingKey],[signed,"shield","A".repeat(4001),signingKey]])
        assert.throws(()=>releaseManifest("1.2.3",...args));
});
test("edition staging rejects malformed versions and empty signatures",()=>{
    assert.throws(()=>releaseManifest("v1.2.3",signed,"combined","fix",signingKey));
    assert.throws(()=>releaseManifest("1.2.3","","shield","fix",signingKey));
});
