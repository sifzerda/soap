import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { editions } from "./edition-manifest.mjs";

const readProject = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");

// Check the files used by both Windows build paths, without invoking a signer.
export function checkReleaseConfig(read = readProject) {
    const json = file => JSON.parse(read(file));
    const version = json("package.json").version;
    assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, "Expected a stable x.y.z release");
    const check = (value, file) => assert.equal(value, version, file + " must match package.json");
    const lock = json("package-lock.json");
    check(lock.version, "package-lock.json");
    check(lock.packages[""].version, "package-lock.json root");
    check(json("spritz/package.json").version, "spritz/package.json");
    for (const [dir, name] of [["src-tauri", "soap"], ["spritz/src-tauri", "spritz"]]) {
        const config = dir + "/tauri.conf.json";
        check(json(config).version, config);
        for (const file of [dir + "/Cargo.toml", dir + "/Cargo.lock"]) {
            const blocks = read(file).split(/^\[\[?package\]\]?\s*$/m).slice(1);
            const local = blocks.map(block => block.split(/^\[/m)[0]).filter(block =>
                block.match(/^name\s*=\s*"([^"]+)"/m)?.[1] === name && !/^source\s*=/m.test(block));
            assert.equal(local.length, 1, "Expected one local " + name + " package in " + file);
            check(local[0].match(/^version\s*=\s*"([^"]+)"/m)?.[1], file);
        }
    }
    const shield = json("src-tauri/tauri.windows.conf.json");
    const combined = json("src-tauri/combined.conf.json");
    for (const edition of editions) {
        const overlay = edition.id === "combined" ? combined : shield;
        assert.equal(overlay.productName, edition.product, edition.id + " installer name mismatch");
        if (Object.hasOwn(overlay, "version")) check(overlay.version, edition.id + " overlay");
    }
    assert.equal(json("spritz/src-tauri/tauri.conf.json").productName, "Soap Spritz", "spritz installer name mismatch");
    return version;
}
