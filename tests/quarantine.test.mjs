import assert from "node:assert/strict";
import test from "node:test";
import { runBatch, confirmText } from "../src/utils/quarantine.ts";
import { reviewInterval, reviewDue } from "../src/utils/retention.ts";

const rows = ["one", "two"].map(id => ({ id, finding: { path: id + ".txt", hash: id } }));
const noop = () => {};
const run = (mode, text, send, stop = () => false) => runBatch(rows, mode, text, send, stop, noop);

test("batch confirmation binds the action and item count", async () => {
    let calls = 0;
    for (const [mode, text] of [["delete", "DELETE"], ["delete", "DELETE 1"], ["restore","DELETE 2"], ["restore",""]])
        await assert.rejects(run(mode, text, () => calls++));
    await assert.rejects(runBatch([rows[0],rows[0]], "delete", "DELETE 2", () => calls++, noop, noop));
    assert.equal(calls, 0);
    assert.equal(confirmText("restore", 2), "RESTORE 2");
});

test("read-only verification checks all records and retains failures", async () => {
    const calls = [];
    const results = await run("verify","",async (cmd,args) => {
        calls.push(cmd);
        if (args.id === "one") throw Error("changed");
        return null;
    });
    assert.deepEqual(calls, ["verify_quarantined", "verify_quarantined"]);
    assert.deepEqual(results.map(r => r.ok), [false,true]);
});

test("a conflicting destination blocks only its own restore", async () => {
    const calls = [];
    const results = await run("restore","RESTORE 2", async (cmd,args) => {
        calls.push([cmd,args.id]);
        return args.id === "one" ? "Occupied" : null;
    });
    assert.deepEqual(calls,[["verify_quarantined","one"],["verify_quarantined","two"],["restore_file","two"]]);
    assert.deepEqual(results.map(r => r.ok), [false,true]);
});

test("deletion uses the existing confirmed per-item operation and stops between items", async () => {
    let done = false;
    const results = await run("delete","DELETE 2",async (cmd,args) => {
        assert.equal(cmd,"remove_quarantined");
        assert.deepEqual(args,{id:"one",hash:"one",confirmation:"DELETE"});
        done = true;
    }, () => done);
    assert.equal(results.length,1);
    assert.equal(results[0].ok,true);
});

test("stopping during preflight prevents restore", async () => {
    let calls = 0;
    await run("restore","RESTORE 2",async () => { calls++; return null; }, () => calls > 0);
    assert.equal(calls,1);
});

test("additional retention periods flag items at the review boundary", () => {
    for (const days of [14,180,365]) {
        assert.equal(reviewInterval(String(days)),days);
        assert.equal(reviewDue(0,days,days*86400000),true);
    }
});
