import test from "node:test";
import assert from "node:assert/strict";
import { managedTimes } from "../src/utils/windowsSchedule.ts";
const daily = {type:"custom",path:"C:\\Private",enabled:true,day:-1,time:"09:05"};
test("shared times produce one trigger with no scan paths or arguments",()=>{
    assert.deepEqual(managedTimes([daily,{...daily,type:"quick"},{...daily,enabled:false,time:"10:05"}]),[{day:-1,date:0,hour:9,minute:5}]);
});
test("weekly and last-day plans remain distinct",()=>{
    assert.deepEqual(managedTimes([{...daily,day:0},{...daily,day:-2,monthDay:0},{...daily,day:-2,monthDay:31}]).map(r=>[r.day,r.date]),[[0,0],[-2,0],[-2,31]]);
});
test("invalid, disabled-only and excessive trigger sets are rejected",()=>{
    for(const change of [{enabled:false},{time:"24:00"},{day:7},{day:-2,monthDay:32}]) assert.throws(()=>managedTimes([{...daily,...change}]));
    assert.throws(()=>managedTimes(Array.from({length:49},(_,i)=>({...daily,time:"09:"+String(i).padStart(2,"0")}))));
});
