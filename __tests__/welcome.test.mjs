import test from "node:test";
import assert from "node:assert/strict";
import {guide,engineLabel} from "../src/utils/welcome.ts";

test("guide only describes the installed modules",()=>{
    assert.deepEqual(guide("combined"),[...guide("shield"),...guide("spritz")]);
    assert.doesNotMatch(JSON.stringify(guide("shield")),/Spritz|cleanup/i);
    assert.doesNotMatch(JSON.stringify(guide("spritz")),/ClamAV|Shield/i);
});
test("disabled and unavailable checks never imply engine coverage",()=>{
    const stale={running:true,databaseVersion:"123"};
    assert.equal(engineLabel(false,stale,null),"Off for scans");
    assert.equal(engineLabel(true,stale,"offline"),"Status unavailable");
    assert.equal(engineLabel(true,null,null),"Checking…");
    assert.equal(engineLabel(true,{...stale,error:"error"},null),"Needs attention");
});
test("engine startup and missing database metadata remain distinct",()=>{
    assert.equal(engineLabel(true,{starting:true},null),"Starting");
    assert.equal(engineLabel(true,{running:true},null),"Running · database unknown");
    assert.equal(engineLabel(true,{running:true,databaseVersion:"123"},null),"Running");
    assert.equal(engineLabel(true,{installed:true},null),"Stopped");
    assert.equal(engineLabel(true,{installed:false},null),"Setup needed");
});
