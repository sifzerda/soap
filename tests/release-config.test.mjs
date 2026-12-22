import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkReleaseConfig } from "../scripts/release-config.mjs";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
test("Windows release versions and product names agree across all three editions", () => {
    assert.equal(checkReleaseConfig(), JSON.parse(read("package.json")).version);
});
for (const file of ["src-tauri/tauri.windows.conf.json", "src-tauri/combined.conf.json", "spritz/src-tauri/tauri.conf.json"]) {
    test("reject installer name drift in " + file, () => {
        assert.throws(() => checkReleaseConfig(path => path === file
            ? JSON.stringify({ ...JSON.parse(read(path)), productName: "Wrong edition" }) : read(path)),
        /installer name mismatch|Soap Spritz/);
    });
}
test("reject mismatched native lockfiles without changing them", () => {
    for (const file of ["src-tauri/Cargo.lock", "spritz/src-tauri/Cargo.lock"]) {
        assert.throws(() => checkReleaseConfig(path => path === file
            ? read(path).replace(/(name = "(?:spritz|soap)"\r?\nversion = ")[^"]+/, "$1invalid") : read(path)),
        /must match package.json/);
    }
});
