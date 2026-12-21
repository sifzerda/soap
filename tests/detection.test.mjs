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
