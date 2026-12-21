import test from "node:test";
import assert from "node:assert/strict";
import { defaults, scanNotice, definitionNotice } from "../src/utils/notifications.ts";
const all = { completed: true, findings: true, definitions: true };
const scan = (cancelled = false, detection = {}) => ({ cancelled, detection: {
    malwareCount: 0, testCount: 0, detections: [], ...detection,
}});
test("notifications are opt-in", () => {
    assert.equal(scanNotice(defaults, scan(false, { malwareCount: 1 })), null);
    assert.equal(definitionNotice(defaults, true), null);
});
test("findings override completion and omit evidence", () => {
    assert.equal(scanNotice(all, scan()), "completed");
    assert.equal(scanNotice(all, scan(false, { detections: ["private"] })), "findings");
    assert.equal(scanNotice(all, scan(false, { testCount: 1 })), "findings");
    assert.equal(scanNotice({...all, findings:false}, scan(false,{ malwareCount:1 })), "completed");
});
test("cancelled scans only alert on findings", () => {
    assert.equal(scanNotice(all, scan(true)), null);
    assert.equal(scanNotice(all, scan(true, { malwareCount: 1 })), "findings");
});
test("unchanged definition checks are silent", () => {
    assert.equal(definitionNotice(all, false), null);
    assert.equal(definitionNotice(all, true), "definitions");
});
