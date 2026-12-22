import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {preview} from "../spritz/privacy-extension/plan.mjs";
import {review,execute} from "../spritz/privacy-extension/execute.mjs";

const now = Date.UTC(2026,7,1);
const plan = (kind,days=null,protect=[])=>({version:1,kind,days,protect});
const mock = () => {
    const calls = [];
    const api = {
        permissions:{request:async p=>{calls.push(p);return true;}},
        history:{deleteRange:async p=>calls.push(p)},
        downloads:{erase:async p=>{calls.push(p);return [5];}},
        browsingData:{remove:async (options,types)=>calls.push([options,types])},
    };
    return {api,calls};
};
async function run(p) {
    const {api,calls} = mock();
    const raw=JSON.stringify(p);
    await execute(api,review(raw,now),raw,"CLEAR",now);
    return calls;
}
test("history and downloads keep recent records and reject exclusions", async()=>{
    for(const kind of ["history","downloads"]) {
        assert.throws(()=>preview(plan(kind,30,["https://example.org"])));
        assert.throws(()=>preview(plan(kind,0)));
    }
    const cutoff=now-7*86400000;
    assert.deepEqual(await run(plan("history",7)),[{permissions:["history"]},{startTime:0,endTime:cutoff}]);
    assert.deepEqual(await run(plan("downloads",7)),[{permissions:["downloads"]},{state:"complete",endedBefore:new Date(cutoff).toISOString()}]);
});
test("protected origins are passed to Chrome without a broader fallback",async()=>{
    const protect=["https://example.org","https://app.example.org:8443"];
    const calls=await run(plan("cookies",null,protect));
    assert.deepEqual(calls,[{permissions:["browsingData"]},[{since:0,excludeOrigins:protect},{cookies:true}]]);
    const storage=await run(plan("storage",null,protect));
    assert.deepEqual(storage[1][0].excludeOrigins,protect);
    assert.deepEqual(Object.keys(storage[1][1]).sort(),["cacheStorage","fileSystems","indexedDB","localStorage","serviceWorkers"]);
});
test("unsupported categories and malformed exclusions fail closed",()=>{
    for (const site of ["file:///x","https://*.org","https://a:b@site.com","https://example.org/path","https://example.org?q","no-scheme",""]) {
        assert.throws(()=>preview(plan("storage",null,[site])));
    }
    assert.throws(()=>preview(plan("passwords")));
    assert.throws(()=>preview(plan("cookies",30)));
    assert.throws(()=>preview({...plan("cookies"),extra:true}));
    assert.throws(()=>preview(plan("storage",null,Array(51).fill("https://example.org"))));
});
test("expired, changed and unconfirmed actions never request access",async()=>{
    const {api,calls}=mock();
    const raw=JSON.stringify(plan("cookies")), snapshot=review(raw,now);
    await assert.rejects(execute(api,snapshot,raw,"CLEAR",now+300001));
    await assert.rejects(execute(api,snapshot,raw+" ","CLEAR",now));
    await assert.rejects(execute(api,snapshot,raw,"",now));
    assert.equal(calls.length,0);
    api.permissions.request=async()=>false;
    await assert.rejects(execute(api,snapshot,raw,"CLEAR",now));
    assert.equal(calls.length,0);
});
test("companion has no required host or site access",()=>{
    const m=JSON.parse(readFileSync(new URL("../spritz/privacy-extension/manifest.json",import.meta.url)));
    assert.deepEqual(m.optional_permissions,["history","downloads","browsingData"]);
    for(const k of ["permissions","host_permissions","optional_host_permissions","content_scripts","externally_connectable"]) assert.equal(m[k],undefined);
});
test("review screen resets consent on edits and rejects excluded history",async()=>{
    const elements = Object.fromEntries(["input","confirm","apply","review","details","summary","result"].map(id=>[id,{focus(){},value:""}]));
    const {calls,api}=mock();
    globalThis.document={getElementById:id=>elements[id]};
    globalThis.chrome=api;
    try {
        await import("../spritz/privacy-extension/review.mjs");
        const {input,confirm,apply,review:button,details,summary,result}=elements;
        input.value=JSON.stringify(plan("storage",null,["https://example.org"]));
        button.onclick();
        assert.match(summary.textContent,/example.org/);
        assert.equal(apply.disabled,true);
        confirm.value="CLEAR"; confirm.oninput();
        assert.equal(apply.disabled,false);
        input.oninput();
        assert.equal(confirm.value,"");
        assert.ok(apply.disabled && details.hidden);
        input.value=JSON.stringify(plan("history",7,["https://example.org"]));
        button.onclick();
        assert.match(result.textContent,/blocked/);
        assert.equal(calls.length,0);
        input.value=JSON.stringify(plan("downloads",30));
        button.onclick(); confirm.value="CLEAR"; confirm.oninput();
        await apply.onclick();
        assert.match(result.textContent,/Files were kept/);
        assert.equal(input.value,"");
        assert.ok(apply.disabled && details.hidden);
        await apply.onclick();
        assert.equal(calls.length,2);
    } finally { delete globalThis.document; delete globalThis.chrome; }
});
