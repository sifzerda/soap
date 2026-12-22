import test from "node:test";
import assert from "node:assert/strict";
import {rowPage} from "../src/utils/rowPage.ts";

test("quarantine pages preserve every original record and order",()=>{
    const rows=Array.from({length:67},(_,id)=>({id}));
    const pages=[0,1,2].map(i=>rowPage(rows,i));
    assert.deepEqual(pages.map(p=>p.visible.length),[25,25,17]);
    assert.deepEqual(pages.flatMap(p=>p.visible),rows);
    assert.equal(pages[1].visible[0],rows[25]);
    assert.equal(rows.length,67);
});
test("quarantine pages clamp after removals and handle empty results",()=>{
    assert.deepEqual(rowPage([],9),{index:0,pages:1,start:0,visible:[]});
    assert.equal(rowPage([1],3).index,0);
    assert.equal(rowPage(new Array(25),0).pages,1);
    assert.equal(rowPage(new Array(26),-1).index,0);
});
