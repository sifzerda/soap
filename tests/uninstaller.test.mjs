import test from "node:test";
import assert from "node:assert/strict";
import { profileName, followUp, routeRows } from "../spritz/installedFilter.ts";
const target = {name:"Slack",product:"ID"};
const other = {name:"Other",product:null};
test("follow-up needs a refreshed nonempty complete inventory",()=>{
    assert.equal(followUp(target,[],false),"unknown");
    assert.equal(followUp(target,[other],true),"unknown");
    assert.equal(followUp(target,[other],false),"absent");
});
test("a remaining product, name or known profile suppresses the shortcut",()=>{
    for (const row of [{...other,product:"id"},{...other,name:" SLACK "},{...other,name:"Slack (x64)"}])
        assert.equal(followUp(target,[row],false),"present");
});
test("profile hints match only supported names",()=>{
    assert.equal(profileName("Microsoft Visual Studio Code (User)"),"Visual Studio Code");
    assert.equal(profileName("Discord Helper"),"");
    assert.equal(profileName("GitHub Desktop"),"GitHub Desktop");
});
test("route filtering does not alter the full inventory",()=>{
    const rows=[target,other];
    assert.deepEqual(routeRows(rows,"msi"),[target]);
    assert.deepEqual(routeRows(rows,"settings"),[other]);
    assert.deepEqual(routeRows(rows,""),[target,other]);
});
