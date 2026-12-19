import test from "node:test";
import assert from "node:assert/strict";
import { classify, engines, evidence } from "../src/utils/classify.ts";
import { formatBytes } from "../src/utils/formatBytes.ts";
import { formatTime } from "../src/utils/formatTime.ts";

const finding = (name, source = "ClamAV", category = "malware") => ({
    name, source, category, hash: "", path: "fixture.txt", size: 0,
});

test("test files take precedence over threat labels", () => {
    assert.equal(classify(finding("Trojan", "YARA-X", "test")), "Test file");
});

test("a local rule name alone cannot assign a threat family", () => {
    assert.equal(classify(finding("Ransomware", "YARA-X")), "Local rule match");
});

test("merged findings use the antivirus label for classification", () => {
    const item = finding("Win.Trojan.Sample / Ransomware", "ClamAV + YARA-X");
    assert.equal(classify(item), "Trojan");
    assert.deepEqual(evidence(item), [["ClamAV", "Win.Trojan.Sample"], ["YARA-X", "Ransomware"]]);
});

test("unpaired evidence stays together", () => {
    const item = finding("Legacy", "Soap SHA-256 + ClamAV");
    assert.deepEqual(evidence(item), [[item.source, item.name]]);
    assert.deepEqual(engines(item.source), ["SHA-256", "ClamAV"]);
});

test("partial words do not trigger a threat classification", () => {
    assert.equal(classify(finding("Sample.Spyglass")), "Unclassified");
});

test("byte display switches units at binary boundaries", () => {
    assert.equal(formatBytes(1023), "1023 B");
    assert.equal(formatBytes(1024), "1.00 KiB");
    assert.equal(formatBytes(1.5 * 1024 ** 2), "1.50 MiB");
    assert.equal(formatBytes(NaN), "0 B");
});

test("elapsed time truncates milliseconds and keeps hours beyond a day", () => {
    assert.equal(formatTime(59999), "00:00:59");
    assert.equal(formatTime(60000), "00:01:00");
    assert.equal(formatTime(90061000), "25:01:01");
});

import { reviewDue, reviewInterval } from "../src/utils/retention.ts";

test("retention defaults to indefinite and ignores invalid values", () => {
    for (const value of [null, "", "-1", "42", "NaN"]) assert.equal(reviewInterval(value), 0);
    assert.equal(reviewInterval("30"), 30);
    assert.equal(reviewDue(0, 0, Date.now()), false);
});

test("review reminder starts at the selected age", () => {
    const week = 7 * 86_400_000;
    assert.equal(reviewDue(10, 7, week + 9), false);
    assert.equal(reviewDue(10, 7, week + 10), true);
});
