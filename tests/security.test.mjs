import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../src-tauri/" + file, import.meta.url), "utf8");
const app = JSON.parse(read("tauri.conf.json")).app;

test("only the local main window receives Soap permissions", () => {
    const cap = JSON.parse(read("capabilities/default.json"));
    assert.deepEqual(app.security.capabilities, [cap.identifier]);
    assert.deepEqual(cap.windows, ["main"]);
    assert.equal(cap.local, true);
    assert.equal(cap.remote, undefined);
    assert.equal(cap.webviews, undefined);
    assert.equal(app.windows.find(w => w.label === "main")?.dragDropEnabled, false);
    assert.deepEqual(cap.permissions, ["core:event:allow-listen", "core:event:allow-unlisten", "dialog:allow-open", "soap-ui"]);
});

test("Rust registration, manifest and local permissions agree", () => {
    const registered = read("src/lib.rs").split("generate_handler![")[1].split("]")[0]
        .split(",").map(x => x.trim().split("::").pop()).filter(Boolean).sort();
    const manifest = read("build.rs").split(".commands(&[")[1].split("]")[0];
    const [permission] = JSON.parse(read("permissions/soap.json")).permission;
    assert.equal(permission.identifier, "soap-ui");
    assert.ok(registered.length > 0);
    assert.deepEqual(permission.commands.allow.sort(), registered);
    assert.deepEqual([...manifest.matchAll(/"(\w+)"/g)].map(m => m[1]).sort(), registered);
});

test("production policy keeps script and image sources local", () => {
    const { csp } = app.security;
    for (const key of ["default-src", "frame-src", "object-src", "base-uri", "form-action"])
        assert.equal(csp[key], "'none'");
    for (const key of ["img-src", "script-src", "style-src"]) assert.equal(csp[key], "'self'");
    assert.equal(csp["connect-src"], "ipc: http://ipc.localhost");
});

import "./spritz-stage31.test.mjs";
