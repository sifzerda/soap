import test from "node:test";
import assert from "node:assert/strict";
import { publicKey, manifest } from "../scripts/update-manifest.mjs";
import { readFileSync } from "node:fs";
const encode = value => Buffer.from(value).toString("base64");
const sig = encode("untrusted comment: fixture\nexample");
test("Windows release targets the matching tag and embeds the signature", () => {
    const p = manifest("0.1.2", sig + "\n").platforms["windows-x86_64"];
    assert.equal(p.url, "https://github.com/sifzerda/soap/releases/download/v0.1.2/Soap-x64-setup.exe");
    assert.equal(p.signature, sig);
});
test("invalid tags and absent signatures are rejected", () => {
    for (const v of ["../", "v1.2.3", "1.1.2-beta", "01.2.3"]) assert.throws(() => manifest(v, sig));
    assert.throws(() => manifest("1.0.0", ""));
});
test("public key import rejects secret-sized data", () => {
    const key = size => encode("untrusted comment: fixture\n" + Buffer.alloc(size).toString("base64"));
    assert.equal(publicKey(key(42)), key(42));
    assert.throws(() => publicKey(key(158)));
});
test("release checks stay on Soap's GitHub endpoint", () => {
    const config = JSON.parse(readFileSync("src-tauri/tauri.conf.json","utf8"));
    assert.deepEqual(config.plugins.updater.endpoints, ["https://github.com/sifzerda/soap/releases/latest/download/latest.json"]);
});
