import { componentRenderer } from "./renderComponent.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { plan, configure } from "../scripts/archive-profile.mjs";

const base = "TCPAddr 127.0.0.1\r\nTCPSocket 3310\r\nForeground yes\r\n";
test("profile keeps unrelated options and stricter caps", () => {
    const initial = base + "ScanArchive no\r\nMaxScanSize 80M\r\nMaxFiles 200\r\nMaxFileSize 512K\r\nMaxRecursion 2\r\nMaxScanTime 10000\r\n# custom\r\n";
    const {output} = plan(initial);
    for (const line of ["ScanArchive yes","MaxScanSize 80M","MaxFiles 200","MaxFileSize 512K","MaxRecursion 2","MaxScanTime 10000","# custom","AlertEncryptedArchive yes","AlertExceedsMax yes"])
        assert.ok(output.includes(line+"\r\n"),line);
    assert.deepEqual(plan(output).changes,[]);
});
test("zero and excessive values are capped", () => {
    const {output} = plan(base+"MaxScanSize 1G\nMaxFiles 0\nMaxRecursion 22\nMaxScanTime 60000\nMaxFileSize 0");
    for (const line of ["MaxScanSize 256M","MaxFiles 5000","MaxRecursion 8","MaxScanTime 45000","MaxFileSize 100M"])
        assert.ok(output.includes(line));
});
test("rejects ambiguous configurations", () => {
    for (const suffix of ["Example", "Include other.conf", "MaxFiles 7\nmaxfiles 8","MaxFiles ten","MaxRecursion 2M","TCPAddr 127.0.0.1"])
        assert.throws(() => plan(base + suffix));
    assert.throws(() => plan(base.replace("127.0.0.1","0.0.0.0")));
});
test("preview is read-only, backup matches and the second apply does nothing", t => {
    const root = mkdtempSync(join(tmpdir(),"soap-archive-"));
    t.after(() => rmSync(root,{recursive:true,force:true}));
    const file = join(root,"clamd.conf");
    writeFileSync(file,base);
    configure(file,false);
    assert.equal(readFileSync(file,"utf8"),base);
    assert.equal(readdirSync(root).length,1);
    const {backup} = configure(file,true);
    assert.equal(readFileSync(backup,"utf8"),base);
    assert.deepEqual(configure(file,true).changes,[]);
    assert.equal(readdirSync(root).length,2);
});

test("collapsed archive coverage shows totals without rendering evidence rows", async t => {
    const render = await componentRenderer(t, "/src/components/scanner/ArchiveCoverage.tsx");
    const data = {
        total: 1, matches: 0, encrypted: 1, limited: 0, unchecked: 0, noMatch: 0,
        details: [{ path: "private.zip", status: "Encrypted", format: "Zip" }],
    };
    const html = render({ data });
    assert.match(html, /1 incomplete/);
    assert.match(html, /1 of 1 recorded/);
    assert.doesNotMatch(html, /private\.zip|<ul|<select/);
    assert.equal(render({}), "");
});
