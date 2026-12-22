import test from "node:test";
import assert from "node:assert/strict";
import { dueRun, nextRun, validPlan, samePlan } from "../src/utils/scanSchedule.ts";
import { windowsTask } from "../src/utils/windowsSchedule.ts";

const at=(y,m,d,h=9)=>new Date(y,m-1,d,h).getTime();
const last={id:"1",type:"quick",enabled:true,day:-2,monthDay:0,time:"09:00",path:"",cursor:at(2028,1,31)};
const exe="C:\\Apps & Utilities\\Soap.exe";
test("last day follows February and year boundaries",()=>{
    assert.equal(nextRun(last),at(2028,2,29));
    assert.equal(nextRun({...last,cursor:at(2027,1,31)}),at(2027,2,28));
    assert.equal(nextRun({...last,cursor:at(2027,12,31)}),at(2028,1,31));
});
test("fixed days skip short months in both directions",()=>{
    const row={...last,monthDay:31,cursor:at(2027,12,31)};
    assert.equal(nextRun({...last,monthDay:31}),at(2028,3,31));
    assert.equal(dueRun([row],at(2028,3,31,8),false).slot,at(2028,1,31));
});
test("only the latest missed month runs once when idle",()=>{
    const now=at(2029,5,2);
    assert.equal(dueRun([last],now,true),null);
    const {slot}=dueRun([last],now,false);
    assert.equal(slot,at(2029,4,30));
    assert.equal(dueRun([{...last,cursor:slot}],now,false),null);
});
test("monthly validation keeps existing plans distinct",()=>{
    for (const monthDay of [-1,32,1.5,null,undefined,"1"]) assert.equal(validPlan({...last,monthDay}),false);
    assert.equal(samePlan(last,{...last,monthDay:1}),false);
    assert.equal(validPlan({...last,day:0}),false);
});
test("task has local calendar triggers with no folder or command arguments",()=>{
    const {monthDay,...base}=last;
    const xml=windowsTask([last,{...last,type:"custom",path:"secret"},{...base,day:1},{...base,day:-1},{...base,day:3,enabled:false}],exe,last.cursor);
    assert.equal(xml.match(/<CalendarTrigger>/g).length,3);
    for(const text of ["2028-02-29T09:00:00","<Day>Last</Day>","<Monday/>","<ScheduleByDay>","LeastPrivilege","InteractiveToken","Apps &amp; Utilities","PT0S"]) assert.ok(xml.includes(text));
    assert.doesNotMatch(xml,/secret|Arguments|Wednesday/);
});
test("task export rejects invalid targets, malformed plans and excessive triggers",()=>{
    for(const path of ["cmd.exe","C:\\evil.exe","C:\\..\\Soap.exe","C:\\Soap.exe /x"]) assert.throws(()=>windowsTask([last],path));
    assert.throws(()=>windowsTask([{...last,time:"09:00<"}],exe));
    assert.throws(()=>windowsTask([{...last,enabled:false}],exe));
    assert.throws(()=>windowsTask(Array.from({length:49},(_,i)=>({...last,time:"09:"+String(i).padStart(2,"0")})),exe));
});
