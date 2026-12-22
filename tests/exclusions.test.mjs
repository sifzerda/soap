import test from "node:test";
import assert from "node:assert/strict";
import { addRule, normalizeRule, restoreRules, MAX_RULES } from "../src/utils/exclusions.ts";

const ext = value => ({kind:"extension", value});
const folder = value => ({kind:"folder", value});
test("normalizes extensions and rejects patterns", () => {
    assert.deepEqual(normalizeRule(ext(" .LoG ")), ext("log"));
    for (const value of ["", ".", "*", "*.exe", "a.b", "x/y", "a".repeat(33)])
        assert.throws(() => normalizeRule(ext(value)));
});
test("normalizes Windows picker paths and prevents duplicate exclusions", () => {
    const rules = addRule([], folder("C:/Work/"));
    assert.deepEqual(rules,[folder("C:\\Work")]);
    assert.throws(() => addRule(rules, folder("c:/WORK")));
    assert.deepEqual(normalizeRule(folder("\\\\?\\C:\\Work")),rules[0]);
    assert.deepEqual(normalizeRule(folder("//?/UNC/server/share/path")),folder("\\\\server\\share\\path"));
});
test("rejects root, wildcard, parent and relative paths", () => {
    for (const p of ["C:/", "//server/share", "relative", "C:/../foo", "C:/folder/*"])
        assert.throws(() => normalizeRule(folder(p)));
});
test("restores only valid unique rules", () => {
    const rules = [null, ext("txt"), ext(".TXT"), {kind:"all"}, folder("D:/safe")];
    assert.deepEqual(restoreRules(rules), [ext("txt"),folder("D:\\safe")]);
    assert.deepEqual(restoreRules(undefined), []);
});
test("bounds rule count and keeps active scan snapshots immutable", () => {
    const rules = Array.from({length:MAX_RULES}, (_,i) => ext(String(i)));
    assert.throws(() => addRule(rules, ext("other")));
    const snapshot = rules.slice(1);
    assert.equal(addRule(snapshot,ext("other")).length,MAX_RULES);
    assert.equal(snapshot.length,MAX_RULES-1);
});
