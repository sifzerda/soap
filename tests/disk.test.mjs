import test from "node:test";
import assert from "node:assert/strict";
import { visibleRows, share } from "../spritz/diskView.ts";
const report = {
    folders:[[300,"Videos",1],[120,"Photos",6]],
    largest:[[300,"Videos/movie.MP4"],[20,"Photos/log.jpg"]],
    by_type:{Documents:[[3,"small.PDF"]]}
};
test("folder count and alphabetical sorts leave size ranking intact",()=>{
    for (const sort of ["name","count"]) {
        assert.equal(visibleRows(report,true,"","",sort)[0][1],"Photos");
        assert.equal(report.folders[0][1],"Videos");
    }
});
test("type rankings retain files outside the overall top list",()=>{
    assert.deepEqual(visibleRows(report,false,"Documents"," pdf ","size"),[[3,"small.PDF"]]);
    assert.deepEqual(visibleRows(report,false,"","pdf","size"),[]);
    assert.deepEqual(visibleRows(report,true,"","video","size"),[[300,"Videos",1]]);
});
test("percentages handle empty, small and ordinary totals",()=>{
    assert.equal(share(0,0),"0%");
    assert.equal(share(1,5000),"<0.1%");
    assert.equal(share(1,3),"33.3%");
    assert.equal(share(3,3),"100%");
});
