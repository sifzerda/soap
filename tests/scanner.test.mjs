import { isScanActive, scanOrigin } from "../src/utils/scanState.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { classify, engines, evidence, prepareFindings, filterFindings } from "../src/utils/classify.ts";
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

import { canUpdate, nextCheck, retryTime } from "../src/utils/definitionSchedule.ts";

test("automatic definition checks require an enabled schedule", () => {
    assert.equal(nextCheck(0, null, 100), null);
    assert.equal(nextCheck(-1, null, null), null);
    assert.equal(nextCheck(6, null, null), 0);
    assert.equal(nextCheck(12, 100, null), 43200100);
});

test("due checks defer during a scan, pause or maintenance", () => {
    for (const status of ["scanning", "paused"]) assert.equal(canUpdate(status, false, 0, 1), false);
    assert.equal(canUpdate("idle", true, 0, 1), false);
    assert.equal(canUpdate("idle", false, null, 1), false);
    assert.equal(canUpdate("idle", false, 2, 1), false);
    assert.equal(canUpdate("completed", false, 2, 2), true);
});

test("failure retries back off and never exceed 24 hours", () => {
    const hour = 3600000;
    assert.equal(retryTime(0, 1), 2 * hour);
    assert.equal(retryTime(0, 2), 4 * hour);
    assert.equal(retryTime(0, 50), 24 * hour);
    assert.equal(nextCheck(6, 10, 24 * hour), 24 * hour);
});

import { dueRun, nextRun, validPlan, samePlan } from "../src/utils/scanSchedule.ts";

const local = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const daily = { id: "a", enabled: true, type: "quick", path: "", time: "09:00", day: -1, cursor: local(1, 8) };

test("new schedules never backfill before creation or re-enabling", () => {
    const row = { ...daily, cursor: local(1, 10) };
    assert.equal(nextRun(row), local(2, 9));
    assert.equal(dueRun([row], local(1, 11), false), null);
});

test("a restart catches only the latest missed day and persists its claim", () => {
    const due = dueRun([daily], local(12, 10), false);
    assert.equal(due.slot, local(12, 9));
    const saved = JSON.parse(JSON.stringify({ ...daily, cursor: due.slot }));
    assert.equal(dueRun([saved], local(12, 11), false), null);
    assert.equal(nextRun(saved), local(13, 9));
});

test("weekly schedules cross year boundaries", () => {
    const row = { ...daily, day: 5, cursor: local(25, 10) };
    assert.equal(nextRun(row), new Date(2027, 0, 1, 9).getTime());
    assert.equal(dueRun([row], local(31, 23), false), null);
});

test("busy and disabled schedules defer or skip execution", () => {
    assert.equal(dueRun([daily], local(1, 9), true), null);
    assert.equal(dueRun([{ ...daily, enabled: false }], local(1, 9), false), null);
    assert.equal(dueRun([daily], local(1, 9), false).slot, local(1, 9));
});

test("multiple due jobs are ordered by scheduled time", () => {
    const earlier = { ...daily, id: "b", time: "08:30" };
    assert.equal(dueRun([daily, earlier], local(1, 10), false).row.id, "b");
});

test("reject invalid times and missing folders, detect duplicate folder plans", () => {
    const custom = { ...daily, type: "custom" };
    assert.equal(validPlan(custom), false);
    assert.equal(validPlan({ ...daily, time: "24:30" }), false);
    assert.equal(validPlan({ ...daily, day: 7 }), false);
    assert.equal(samePlan({ ...custom, path: "C:/Demo" }, { ...custom, path: "c:/demo" }), true);
});

test("calendar scheduling keeps local time across daylight saving changes", () => {
    for (const month of [3, 9]) {
        const cursor = new Date(2026, month, month === 3 ? 4 : 3, 9);
        const next = new Date(nextRun({ ...daily, cursor: cursor.getTime() }));
        assert.equal(next.getHours(), 9);
        assert.equal(next.getDate(), cursor.getDate() + 1);
    }
});

test("filtered results preserve the saved finding index and paired evidence", () => {
    const item = finding("Trojan / Demo", "ClamAV + YARA-X");
    const { records, groups } = prepareFindings([finding("Virus"), item, finding("Virus")]);
    assert.deepEqual(groups, ["Trojan", "Virus"]);
    const results = filterFindings(records, "  DEMO ", "Trojan", "YARA-X");
    assert.deepEqual(results.map(row => row.index), [1]);
    assert.equal(results[0].item, item);
    assert.deepEqual(results[0].pairs, evidence(item));
    assert.deepEqual(filterFindings(records, "Demo", "Virus", ""), []);
});

test("clearing filters reuses the complete list and original ordering", () => {
    const { records } = prepareFindings([finding("Spyware"), finding("Adware")]);
    assert.equal(filterFindings(records, "   ", "", ""), records);
    assert.deepEqual(filterFindings(records, "", "Adware", "").map(row => row.index), [1]);
    assert.deepEqual(records.map(row => row.index), [0, 1]);
});

test("search matches individual fields without combining adjacent text", () => {
    const { records } = prepareFindings([{ ...finding("Sample", "Soap SHA-256"), hash: "Cafe012", path: "Résumé.txt" }]);
    for (const query of ["résumé", "CAFE", "unclassified", "soap sha", "sample"]) {
        assert.equal(filterFindings(records, query, "", "SHA-256").length, 1);
    }
    assert.equal(filterFindings(records, "sample résumé", "", "").length, 0);
    assert.equal(filterFindings(records, "", "", "ClamAV").length, 0);
});

test("paused and running scans both prevent overlapping work", () => {
    for (const status of ["scanning", "paused"]) assert.ok(isScanActive(status));
    for (const status of ["idle", "failed", "cancelled", "completed"]) assert.equal(isScanActive(status), false);
});

test("scan requests have one origin even for an empty scheduled path", () => {
    assert.equal(scanOrigin(), "manual");
    assert.equal(scanOrigin({ path: "" }), "scheduled");
    assert.equal(scanOrigin({ path: "C:\\Demo", explorer: true }), "explorer");
});

import { dashboardState, matchesSetting } from "../src/utils/dashboard.ts";

test("dashboard returns to the active scan and distinguishes pauses", () => {
    assert.equal(dashboardState("scanning", 2, 0)[1], "View progress");
    assert.equal(dashboardState("paused", 0, 0)[1], "View controls");
    assert.equal(dashboardState("idle", 0, 0)[1], "Set up quick scan");
});
test("dashboard preserves failure, cancellation and partial results", () => {
    assert.equal(dashboardState("failed", 0, 0)[0], "Scan failed");
    assert.equal(dashboardState("cancelled", 1, 1)[0], "Scan cancelled");
    assert.equal(dashboardState("completed", 0, 1)[0], "Completed with errors");
    assert.equal(dashboardState("completed", 1, 1)[0], "Findings to review");
});
test("settings search requires every term regardless of order and case", () => {
    assert.ok(matchesSetting("  daily  SCAN ", "Scanning schedule daily"));
    assert.ok(!matchesSetting("daily yara", "Scanning schedule daily"));
    assert.ok(matchesSetting("", "General"));
});

import "./monthly.test.mjs";

import "./disk.test.mjs";

import "./uninstaller.test.mjs";

import "./cacheProfiles.test.mjs";

import "./navigation.test.mjs";

import "./resilience.test.mjs";
import "./updateSchedule.test.mjs";
import "./windowsTask.test.mjs";
import "./memory.test.mjs";
