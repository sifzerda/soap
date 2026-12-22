import test from "node:test";
import assert from "node:assert/strict";
import { pageStats, compareRows, readReport, groups, coverage, cell, toJson, csvBlob } from "../src/utils/reports.ts";
import { INITIAL_PROGRESS as empty } from "../src/types/scanner.ts";

const entry = { id:42, kind:"custom", started:1, finished:21, files:10, cancelled:true, roots:"C:/A,B", malwareCount:1, testCount:1 };
const report = { ...empty, files:10, elapsedMs:1250, cancelled:true, detection:{
    ...empty.detection, hashed:8, malwareCount:1, testCount:1, cache:{ hits:3 },
    clamav:{ enabled:true, scanned:4 }, yara:{ enabled:false, scanned:0 },
    detections:[{name:"Trojan",source:"ClamAV",category:"malware",path:"A.txt",hash:"abc",size:12},
        {name:"EICAR",source:"ClamAV",category:"test",path:"B.txt",hash:"def",size:20}]
}};
test("history totals preserve cancellation and test counts",()=>{
    assert.deepEqual(pageStats([entry, {...entry,cancelled:false}]), {files:20,matches:2,tests:2,partial:1});
});
test("coverage separates live and reused checks and ignores disabled engines",()=>{
    const [sha,av,yara]=coverage(report);
    assert.deepEqual([sha.checked,sha.total,av.checked,av.cached,av.total,yara.cached],[8,10,4,3,8,0]);
    assert.equal(coverage(empty)[1].enabled,undefined);
});
test("classifications count all stored findings",()=>{
    assert.deepEqual(Object.fromEntries(groups(report)),{"Test file":1,Trojan:1});
    assert.deepEqual(groups(empty),[]);
});
test("comparison distinguishes an unavailable value from zero",()=>{
    const rows=compareRows(report,empty);
    assert.equal(rows.find(r=>r.name==="Active seconds").delta,1.25);
    assert.equal(rows.find(r=>r.name==="Reused results").delta,undefined);
});
test("JSON keeps full records and the cancelled flag",()=>{
    const out=JSON.parse(toJson(entry,report));
    assert.deepEqual(out.scan,entry);
    assert.deepEqual(out.report,report);
    assert.throws(()=>readReport("{}"));
    assert.deepEqual(readReport(JSON.stringify(empty)),empty);
});
test("CSV quotes commas, quotes and spreadsheet formula prefixes",()=>{
    assert.equal(cell('a,"b"'),'"a,""b"""');
    for (const prefix of ["=", "+","-", "@","\t=", "  @","＝"]) assert.ok(cell(prefix+"test").startsWith("\"'"));
    assert.equal(cell("a\nb"),'"a b"');
});
test("CSV includes a summary for zero findings and rows for stored errors and archive details",async()=>{
    assert.equal((await csvBlob(entry,empty).text()).trim().split("\r\n").length,2);
    const data=await csvBlob(entry,{...report,errorDetails:[{path:"error",message:"denied"}],detection:{...report.detection,archives:{details:[{status:"Encrypted"}]}}}).text();
    assert.equal(data.trim().split("\r\n").length,6);
    assert.ok(data.includes('"C:/A,B"'));
    assert.ok(data.includes('"Encrypted"'));
});

test("chunked CSV retains BOM, escaping, Unicode and ordering across chunks",async()=>{
    const data={...report,errorDetails:Array.from({length:1600},(_,i)=>({path:'C:/a,"📁'+i,message:"=example"}))};
    const blob=csvBlob(entry,data);
    assert.ok(blob.size>131072);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [239, 187, 191]);
    const lines = new TextDecoder("utf-8", {fatal:true}).decode(bytes).split("\r\n");
    assert.equal(lines.pop(), "");
    assert.equal(lines.length, 4 + data.errorDetails.length);
    for (const [index, line] of lines.slice(4).entries()) {
        const expected = `"42","custom","1970-01-01T00:00:00.001Z","true","10","8","1","1","0","error","C:/a,""📁${index}","","","'=example","",""`;
        assert.equal(line, expected);
    }
});
test("comparison keeps only scalar results",()=>{
    const rows=compareRows(empty,report);
    assert.equal(rows.length,8);
    for (const row of rows) for (const field of Object.values(row))
        assert.ok(["number","string","undefined"].includes(typeof field));
});

import { createReportReader } from "../src/utils/reportReader.ts";
import { setImmediate as settle } from "node:timers/promises";

test("simultaneous report views share one read and release it after delivery", async () => {
    const reads = [], received = [], errors = [];
    const watch = createReportReader(async id => {
        reads.push(id);
        return JSON.stringify({ ...empty, files: id });
    });
    const subscribe = id => watch(id, value => received.push(value), e => errors.push(e));
    const cancel = subscribe(7);
    subscribe(7);
    subscribe(7);
    subscribe(8);
    cancel();
    await settle();
    assert.deepEqual(reads, [7, 8]);
    assert.deepEqual(received.map(r => r.files), [7, 7, 8]);
    assert.equal(received[0], received[1]);
    subscribe(7);
    await settle();
    assert.deepEqual(reads, [7, 8, 7]);
    assert.notEqual(received[0], received[3]);
    assert.deepEqual(errors, []);
});

test("cancelled reports stay silent and failed or malformed reads can retry", async () => {
    let calls = 0;
    const errors = [], results = [];
    const watch = createReportReader(async () => {
        if (++calls === 1) throw Error("Unavailable");
        return calls === 2 ? "{}" : JSON.stringify(empty);
    });
    const subscribe = () => watch(12, r => results.push(r), e => errors.push(e));
    const cancel = subscribe();
    subscribe();
    cancel();
    await settle();
    assert.deepEqual(errors, ["Error: Unavailable"]);
    subscribe();
    await settle();
    assert.match(errors[1], /unsupported format/);
    subscribe();
    await settle();
    assert.equal(results.length, 1);
    assert.equal(calls, 3);
});
