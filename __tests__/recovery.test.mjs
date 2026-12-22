import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewKey} from "../src/utils/classify.ts";
import {chromePlan,recoveryCandidates,isBlocked} from "../src/utils/remediation.ts";
import {names} from "../shield/recovery/catalogue.mjs";
import {apply,preview,records,plan} from "../shield/recovery/guard.mjs";

const id="a".repeat(32);
const row={name:"Ask Toolbar",kind:"Extension",indicator:"P003",location:"Chrome · Default · "+id+" · 2.1"};
const raw=chromePlan(row);
function fixture() {
    const data=new Map(),calls=[];
    const store={get length(){return data.size;},key:i=>[...data.keys()][i],
        getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
    const entry={...plan(raw),type:"extension",enabled:true,installType:"normal",mayDisable:true,mayEnable:true,
        permissions:["tabs"],hostPermissions:[]};
    const api={runtime:{id:"self"},permissions:{request:async()=>true},management:{
        get:async()=>({...entry}),
        setEnabled:async(key,on)=>{
            assert.equal(key,id);
            assert.equal(records(store)[0].state,on?"disabled":"pending");
            calls.push(on);entry.enabled=on;
        },
    }};
    return {api,entry,store,calls};
}
test("saved remediation preserves the original index and blocks suspected false positives",()=>{
    const hit={name:"Win.Adware.Example",category:"malware",source:"ClamAV",hash:"a".repeat(64),path:"one.exe"};
    const stats={detections:[{...hit,category:"test"},{...hit,name:"Win.Trojan.Example"},hit,{...hit,source:"YARA-X"}]};
    const rows=recoveryCandidates(stats);
    assert.equal(rows.length,1);
    assert.equal(rows[0].index,2);
    assert.equal(isBlocked(rows[0].key,{}),false);
    assert.equal(isBlocked(rows[0].key,{[reviewKey(hit)]:"Suspected false positive"}),true);
    assert.equal(isBlocked(recoveryCandidates({detections:[{...hit,hash:""}]})[0].key,{}),true);
});
test("companion catalogue is limited to Shield extension rules",()=>{
    const db=JSON.parse(readFileSync(new URL("../src/rules/adware.json",import.meta.url)));
    assert.deepEqual(names,Object.fromEntries(db.entries.filter(x=>x.scope!=="Application").map(x=>[x.id,x.names])));
    assert.equal(chromePlan({...row,firefox:"Active"}),"");
    assert.equal(chromePlan({...row,location:row.location.replace("Chrome","Edge")}),"");
    assert.equal(chromePlan({...row,indicator:null}),"");
    assert.throws(()=>plan(raw.replace("Ask Toolbar","Other")));
    assert.throws(()=>plan(raw.replace("P003","P004")));
    assert.throws(()=>plan(raw.replace(id,"invalid")));
});
test("backup precedes disable and verified restore clears the record",async()=>{
    const {api,store,calls}=fixture();
    const first=await preview(api,store,raw);
    await assert.rejects(apply(api,store,first,"RESTORE"));
    await assert.rejects(apply(api,store,{...first,time:0},"DISABLE"));
    await apply(api,store,first,"DISABLE");
    assert.equal(records(store)[0].state,"disabled");
    await assert.rejects(apply(api,store,first,"DISABLE"));
    await apply(api,store,await preview(api,store,raw,true),"RESTORE");
    assert.deepEqual(calls,[false,true]);
    assert.equal(store.length,0);
});
test("managed apps, changes after review and unavailable backups block action",async()=>{
    for(const diff of [{installType:"admin"},{version:"3.0"},{name:"Other"},{mayDisable:false},{permissions:["history"]},{enabled:false}]) {
        const {api,store,entry,calls}=fixture();
        const first=await preview(api,store,raw);
        Object.assign(entry,diff);
        await assert.rejects(apply(api,store,first,"DISABLE"));
        assert.equal(calls.length,0);
    }
    const {api,store,calls}=fixture();
    const first=await preview(api,store,raw);
    store.setItem=()=>{throw Error("No storage");};
    await assert.rejects(apply(api,store,first,"DISABLE"));
    assert.equal(calls.length,0);
});
test("permission changes block restoration without deleting the record",async()=>{
    const {api,store,calls,entry}=fixture();
    await apply(api,store,await preview(api,store,raw),"DISABLE");
    entry.disabledReason="permissions_increase";
    await assert.rejects(preview(api,store,raw,true));
    delete entry.disabledReason;
    entry.hostPermissions=["<all_urls>"];
    await assert.rejects(preview(api,store,raw,true));
    assert.deepEqual(calls,[false]);
    assert.equal(store.length,1);
});
test("Chrome denial and cancelled actions do not claim success",async()=>{
    const {api,store,calls}=fixture();
    api.permissions.request=async()=>false;
    await assert.rejects(preview(api,store,raw));
    api.permissions.request=async()=>true;
    api.management.setEnabled=async()=>{throw Error("Cancelled");};
    await assert.rejects(apply(api,store,await preview(api,store,raw),"DISABLE"));
    assert.equal(store.length,0);
    assert.equal(calls.length,0);
});
