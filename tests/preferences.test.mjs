import test from "node:test";
import assert from "node:assert/strict";
import {preferences,defaults,cleanupDefaults,resetSection} from "../src/utils/preferences.ts";
import {rowPage} from "../src/utils/rowPage.ts";

const custom={scale:120,rows:50,reduced:true,system:14,cache:90,developer:7};
test("invalid preferences restore defaults and discard unrelated fields",()=>{
    for(const input of [false,null,{},[],{scale:0,rows:500,reduced:"yes",system:-2,developer:0,cache:"90",exclusions:[]}])
        assert.deepEqual(preferences(input),defaults);
    assert.deepEqual(preferences({...custom,other:"x"}),custom);
});
test("existing cleanup thresholds are preserved on first launch",()=>{
    assert.deepEqual(cleanupDefaults(defaults,false,false),{days:7,batch:25});
    assert.deepEqual(cleanupDefaults(defaults,false,true),{days:7,batch:25});
    assert.deepEqual(cleanupDefaults(defaults,true,false),{days:30,batch:25});
});
test("preview snapshots do not change when defaults change",()=>{
    const data=preferences(custom);
    const result=cleanupDefaults(data,false,true);
    data.cache=7;
    data.rows=10;
    assert.deepEqual(result,{days:90,batch:50});
    assert.deepEqual(cleanupDefaults(data,false,false),{days:14,batch:10});
    assert.deepEqual(cleanupDefaults(data,true,false),{days:7,batch:10});
});
test("reset only the selected group",()=>{
    assert.deepEqual(resetSection(custom,true),{...custom,system:7,cache:7,developer:30});
    assert.deepEqual(resetSection(custom,false),{...custom,scale:100,rows:25,reduced:false});
});
test("supported group sizes keep the full ordered list reachable",()=>{
    const rows=Array.from({length:123},(_,i)=>i);
    for(const size of [10,25,50,0,Infinity]){
        const {pages}=rowPage(rows,0,size);
        assert.deepEqual(Array.from({length:pages},(_,i)=>rowPage(rows,i,size).visible).flat(),rows);
    }
});
