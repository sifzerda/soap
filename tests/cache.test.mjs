import test from "node:test";
import assert from "node:assert/strict";
import { useCachedResults, missingVerdicts } from "../src/utils/scanCache.ts";

test("incremental checks are opt-in and bypassed for direct Explorer scans", () => {
    assert.equal(useCachedResults(false,false),false);
    assert.equal(useCachedResults(undefined,false),false);
    assert.equal(useCachedResults(true,false),true);
    assert.equal(useCachedResults(true,false,true),false);
});
test("one fresh scan leaves the next request unchanged", () => {
    assert.equal(useCachedResults(true,true),false);
    assert.equal(useCachedResults(true,false),true);
});
test("coverage counts reused and live checks separately and reads old reports", () => {
    assert.equal(missingVerdicts(50,30,19),1);
    assert.equal(missingVerdicts(50,30,20),0);
    assert.equal(missingVerdicts(50,30),20);
    assert.equal(missingVerdicts(0,1,2),0);
});
