import test from "node:test";
import assert from "node:assert/strict";
import { frequency, timestamp, due } from "../src/utils/updateSchedule.ts";
const day = 86400000, now = 30 * day;
test("update checks require explicit opt-in",()=>{
    for(const value of [null,true,"automatic","manual",{}]) assert.equal(due(frequency(value),0,0,now),false);
    assert.equal(due("daily",0,0,now),true);
});
test("successful checks respect daily and weekly boundaries",()=>{
    for(const [mode,days] of [["daily",1],["weekly",7]]) {
        assert.equal(due(mode,now-days*day+1,0,now),false);
        assert.equal(due(mode,now-days*day,0,now),true);
    }
});
test("failed checks wait one hour and future timestamps cannot block updates",()=>{
    assert.equal(due("daily",0,now-3599999,now),false);
    assert.equal(due("daily",0,now-3600000,now),true);
    assert.equal(due("weekly",now+day,now+1,now),true);
    for(const value of ["123",NaN,Infinity,-1]) assert.equal(timestamp(value,now),0);
});
