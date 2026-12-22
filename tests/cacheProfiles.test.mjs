import test from "node:test";
import assert from "node:assert/strict";
import {filterCaches} from "../spritz/cacheFilters.ts";
import {displayedSummary} from "../src/utils/cleanup.ts";

const list = [
    {id:"one",browser:"Chrome Beta",profile:"Profile 2",kind:"Script cache",running:true},
    {id:"two",browser:"Chrome",profile:"Default",kind:"Web cache",running:false},
    {id:"three",browser:"Chrome Beta",profile:"Profile 2",kind:"WebAssembly cache",running:null}
];
test("cache search keeps the original IDs and process status",()=>{
    assert.deepEqual(filterCaches(list," BETA ",""),[list[0],list[2]]);
    assert.deepEqual(filterCaches(list,"profile 2","WebAssembly cache"),[list[2]]);
    assert.deepEqual(filterCaches(list,"default","Script cache"),[]);
    assert.equal(filterCaches(list,"","").length,3);
});
test("displayed sizes and off-screen selections stay distinct",()=>{
    const rows=[{name:"a",bytes:13},{name:"b",bytes:15}];
    const selected=new Set(["b","c"]);
    assert.deepEqual(displayedSummary(rows,selected,2),{bytes:28,hidden:1});
    assert.deepEqual(displayedSummary([],selected,2),{bytes:0,hidden:2});
    assert.deepEqual(displayedSummary(rows,new Set(),0),{bytes:28,hidden:0});
});
