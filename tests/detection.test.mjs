import test from "node:test";
import assert from "node:assert/strict";
import { assess, classify, prepareFindings, reviewedFindings, reviewKey, updateReviews } from "../src/utils/classify.ts";
import { readFileSync } from "node:fs";
import { appendStarter as append } from "../src/utils/yaraDraft.ts";
const starterRules = readFileSync(new URL("../src/rules/pdf-review.yar",import.meta.url),"utf8");
const appendStarter = draft => append(draft,starterRules);
const hit = { name:"Win.Trojan.Sample", source:"ClamAV", category:"malware", hash:"a".repeat(64), size:4, path:"a.txt" };
const local = { ...hit, source:"YARA-X", name:"Ransomware" };
const fp = "b".repeat(64);

test("test results and local names cannot assign high severity", () => {
    assert.equal(assess({...hit, category:"test"}).severity,"Test");
    assert.equal(assess(local).confidence,"Limited");
    assert.equal(assess(local).severity,"Review");
    assert.equal(assess({...hit,name:"Heuristics.Trojan"}).confidence,"Limited");
});
test("distinguishes exact matches, antivirus and ambiguous evidence", () => {
    assert.equal(assess({...hit,source:"Soap SHA-256"}).confidence,"Exact signature");
    assert.equal(assess(hit).severity,"High");
    assert.equal(assess(hit).confidence,"Engine match");
    assert.equal(assess({...hit,name:"PUA.Toolbar"}).severity,"Moderate");
    const legacy = {...local,source:"ClamAV + YARA-X"};
    assert.equal(classify(legacy),"Unclassified");
    assert.equal(assess(legacy).severity,"Review");
});
test("review scope follows content and signature but never an unrelated rule revision", () => {
    const key = reviewKey(local,fp);
    assert.ok(key);
    assert.equal(key,reviewKey({...local,path:"new.txt"},fp));
    assert.notEqual(key,reviewKey(local,"d".repeat(64)));
    assert.notEqual(key,reviewKey({...local,hash:"f".repeat(64)},fp));
    assert.notEqual(key,reviewKey({...local,name:"changed"},fp));
    assert.equal(reviewKey(local),"");
    assert.equal(reviewKey({...hit,hash:""}),"");
});
test("review filters preserve original indices, counts and raw evidence", () => {
    const {records} = prepareFindings([local,hit],fp);
    const key = records[1].key;
    const marked = updateReviews({},key,"Suspected false positive");
    assert.equal(reviewedFindings(records,"High","Engine match","Suspected false positive",marked)[0].index,1);
    assert.equal(reviewedFindings(records,"","","",marked).length,2);
    assert.equal(records[1].item,hit);
    assert.deepEqual(updateReviews(marked,key,"Needs review"),{});
    assert.throws(() => updateReviews({},key,"Exclude"));
});
test("starter rules append without replacing drafts and reject overflow or duplicates", () => {
    const draft = "rule Existing { condition: false }";
    assert.ok(appendStarter(draft).startsWith(draft));
    assert.equal(appendStarter(""),starterRules);
    assert.throws(() => appendStarter(starterRules));
    assert.throws(() => appendStarter("é".repeat(32768)));
});

test("unfiltered review keeps the same array and preserves merged evidence", () => {
    const inputs = [hit, local, {...hit, source:"ClamAV + YARA-X", name:"Win.Trojan.Sample / Local"}];
    const {records} = prepareFindings(inputs, fp);
    assert.equal(reviewedFindings(records, "", "", "", {}), records);
    for (const row of records) {
        assert.deepEqual(row.rating, assess(row.item));
        assert.equal(row.key, reviewKey(row.item, fp));
    }
});

import { filterReview } from "../src/utils/adware.ts";
test("adware review searches evidence and separates policy from extension findings",()=>{
    const policy={kind:"Policy",name:"Search",location:"Edge",evidence:["Managed search provider"]};
    const extension={kind:"Extension",name:"New tab",location:"Chrome",evidence:["Search override"]};
    const items=[policy,extension];
    assert.deepEqual(filterReview(items,"Extension"," search "),[extension]);
    assert.deepEqual(filterReview(items,"","EDGE"),[policy]);
    assert.deepEqual(filterReview(items,"Application",""),[]);
    assert.deepEqual(filterReview(items,"",""),items);
});

test("offline adware catalogue has unique names, scoped rules and source references",()=>{
    const db=JSON.parse(readFileSync(new URL("../src/rules/adware.json",import.meta.url),"utf8"));
    const ids=new Set(), names=new Set();
    assert.ok(db.version >= 1 && db.entries.length >= 20);
    for (const entry of db.entries) {
        assert.match(entry.id,/^P\d{3}$/);
        assert.ok(!ids.has(entry.id));
        ids.add(entry.id);
        assert.ok(["Application","Extension","Both"].includes(entry.scope));
        assert.ok(["Adware","Potentially unwanted"].includes(entry.category));
        assert.match(entry.source,/^https:\/\/www\.(microsoft\.com\/en-us\/wdsi\/threats\/|malwarebytes\.com\/blog\/detections\/)/);
        assert.ok(entry.names.length>0);
        for(const name of entry.names) {
            assert.ok(name.length>=5 && name.trim()===name && !names.has(name.toLowerCase()));
            names.add(name.toLowerCase());
        }
    }
});
test("catalogue filter keeps policy and permission-only findings separate",()=>{
    const rule={kind:"Application",name:"Example",location:"All users",evidence:[],indicator:"P001"};
    const policy={...rule,kind:"Policy",indicator:null};
    assert.deepEqual(filterReview([rule,policy],"","",true),[rule]);
    assert.deepEqual(filterReview([rule,policy],"","p001"),[rule]);
    assert.deepEqual(filterReview([rule,policy],"Policy","",true),[]);
});

test("Firefox review separates saved state, other browsers and catalogue matches",()=>{
    const active={kind:"Extension",name:"A",location:"Firefox",evidence:["proxy"],firefox:"Active"};
    const disabled={...active,firefox:"Disabled",indicator:"P001"};
    const unknown={...active,firefox:"Unknown"};
    const inactive={...active,firefox:"Inactive"};
    const other={...active,firefox:null,location:"Edge"};
    const rows=[active,disabled,unknown,inactive,other];
    assert.deepEqual(filterReview(rows,"","",false,"all"),rows.slice(0,4));
    assert.deepEqual(filterReview(rows,"","PROXY",false,"Active"),[active]);
    assert.deepEqual(filterReview(rows,"","",true,"all"),[disabled]);
    assert.deepEqual(filterReview(rows,"","",false,"Unknown"),[unknown]);
    assert.deepEqual(filterReview(rows,"","",false,"Inactive"),[inactive]);
    assert.deepEqual(filterReview(rows,"",""),rows);
});

import {filterLaunches} from "../src/utils/launchReview.ts";
test("launch review keeps disabled tasks, missing files and unresolved startup entries separate",()=>{
    const task={name:"Updater",source:"Task",enabled:false,state:"Missing",path:"C:\\Old.exe",indicator:null,reasons:["File missing"]};
    const entry={name:"Link",source:"User",enabled:null,state:"Unknown",path:null,indicator:null,reasons:[]};
    const items=[task,entry];
    for (const mode of ["flags","missing","tasks"]) assert.deepEqual(filterLaunches(items,mode,"OLD"),[task]);
    for (const mode of ["startup","unknown"]) assert.deepEqual(filterLaunches(items,mode,""),[entry]);
    assert.deepEqual(filterLaunches(items,"flags","Link"),[]);
    assert.deepEqual(filterLaunches(items,"all",""),items);
});

test("task helper reads local action paths without requesting arguments or changing tasks",()=>{
    const script=readFileSync(new URL("../src-tauri/src/scanner/read_tasks.ps1",import.meta.url),"utf8");
    assert.match(script,/\$service\.Connect\(\)/);
    assert.match(script,/\$action\.Path/);
    assert.doesNotMatch(script,/\.Arguments\b|\.Run\(|\.DeleteTask\(|\.RegisterTask|Invoke-Expression|Start-Process|\.Enabled\s*=/i);
    const spritz=readFileSync(new URL("../spritz/src-tauri/permissions/spritz.json",import.meta.url),"utf8");
    assert.ok(!spritz.includes("review_launches"));
});

import {changes,filterSettings} from "../src/utils/networkReview.ts";
test("network changes compare displayed destinations and ignore ordering",()=>{
    const a={group:"Browser",scope:"Edge",field:"Search",value:"https://example.org",note:"Managed",review:false};
    const b={...a,group:"DNS",field:"Static",value:"127.0.0.1",review:true};
    const report={rows:[a,b],skipped:0,limited:false};
    assert.deepEqual(changes(report,{...report,rows:[b,a]}),{added:[],removed:[]});
    const c={...b,value:"::1"};
    assert.deepEqual(changes(report,{...report,rows:[a,c]}),{added:[c],removed:[b]});
    assert.equal(changes({...report,skipped:1},report),null);
    assert.equal(changes(report,{...report,limited:true}),null);
    assert.deepEqual(filterSettings(report.rows,"DNS","STATIC",true),[b]);
    assert.deepEqual(filterSettings(report.rows,"Browser","",true),[]);
});
import "./recovery.test.mjs";
