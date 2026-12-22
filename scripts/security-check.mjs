import {existsSync,readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {privatePath,npmMetadata,cargoMetadata} from "./security-policy.mjs";
import {publicKey} from "./update-manifest.mjs";

import {checkEditions} from "./edition-policy.mjs";

const release = process.argv.includes("--release");
const read = f => readFileSync(f,"utf8");
const json = f => JSON.parse(read(f));
checkEditions(json);
console.log("Edition permissions, production CSP and update routes match the reviewed policy.");
const issues = [];
function prerequisite(message) {
    if (release) issues.push(message);
    else console.warn("Pending release check: "+message);
}
const npm = npmMetadata(json("package-lock.json"));
console.log("npm metadata:",npm.registry,"registry packages and",npm.bundled,"bundled packages.");
for (const file of ["src-tauri/Cargo.lock","spritz/src-tauri/Cargo.lock"]) {
    if (!existsSync(file)) { prerequisite("Missing "+file); continue; }
    const raw = read(file);
    console.log(file,cargoMetadata(raw),"registry entries with checksums.");
    if (file==="src-tauri/Cargo.lock" && !/^name = "tauri-plugin-updater"\r?$/m.test(raw))
        prerequisite("Refresh the main Cargo.lock for the updater.");
}
const git = spawnSync("git",["ls-files","-z","--cached","--","."],{encoding:"utf8",maxBuffer:16*1024*1024});
if (git.status!==0) prerequisite("Git index unavailable. Check tracked paths in the Soap repository.");
else {
    const probes = [".env",".env.release","soap.key","soap.pem","soap.pfx","soap.db","soap.db-wal"];
    const ignored = spawnSync("git",["check-ignore","--no-index","-z","--stdin"],{
        input:probes.join("\0")+"\0",encoding:"utf8"
    });
    const covered = new Set((ignored.stdout || "").split("\0"));
    if (ignored.status !== 0 || probes.some(path=>!covered.has(path)))
        prerequisite("Check Git ignore rules for local credentials and database files.");
    const paths = git.stdout.split("\0").filter(privatePath);
    if (paths.length) issues.push(paths.length+" tracked path(s) match private file patterns. Review git ls-files locally.");
}
const key = json("src-tauri/tauri.conf.json").plugins.updater.pubkey;
if (!key?.trim()) prerequisite("No updater public key configured.");
else publicKey(key);
console.log("Offline checks only. Dependency advisory checks and Windows acceptance tests are separate.");
if (issues.length) {
    for (const message of issues) console.error(message);
    process.exitCode=1;
}
