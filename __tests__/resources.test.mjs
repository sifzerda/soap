import test from "node:test";
import assert from "node:assert/strict";
import { resourceMetrics } from "../src/utils/resources.ts";

const sample = { mode:"Adaptive", workerLimit:2, ceiling:4, cpu:0, memory:61, adjustments:3 };
test("historical reports can omit resource readings", () => {
    assert.deepEqual(resourceMetrics(),[]);
    assert.deepEqual(resourceMetrics({...sample,workerLimit:0}),[]);
});
test("CPU zero and unavailable readings are different", () => {
    assert.equal(resourceMetrics(sample)[0][1],"0%");
    for (const cpu of [null,undefined,-1,101,NaN])
        assert.equal(resourceMetrics({...sample,cpu})[0][1],"—");
});
test("displayed worker limits are distinct from system load", () => {
    assert.deepEqual(resourceMetrics(sample), [
        ["System CPU","0%"],["System RAM","61%"],["Worker limit","2 / 4"],["Adjustments","3"]
    ]);
});
