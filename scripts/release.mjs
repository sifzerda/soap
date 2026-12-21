import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync } from "node:fs";
import { publicKey, manifest } from "./update-manifest.mjs";
const [, , mode, file] = process.argv;
const path = "src-tauri/tauri.conf.json";
const config = JSON.parse(readFileSync(path, "utf8"));
const updater = config.plugins.updater;
if (mode === "key") {
    if (!file?.endsWith(".pub")) throw Error("Provide your .pub file path.");
    const value = publicKey(readFileSync(file, "utf8"));
    if (updater.pubkey && updater.pubkey !== value) throw Error("A different key is already configured.");
    updater.pubkey = value;
    writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
    console.log("Public key configured.");
} else {
    publicKey(updater.pubkey);
    if (process.platform !== "win32" || process.arch !== "x64" || process.env.CARGO_BUILD_TARGET)
        throw Error("Use native x64 Windows with the default Rust target.");
    if (!process.env.TAURI_SIGNING_PRIVATE_KEY) throw Error("Set TAURI_SIGNING_PRIVATE_KEY.");
    const version = config.version;
    if (mode === "stage") {
        const dir = "src-tauri/target/release/bundle/nsis/";
        const files = readdirSync(dir).filter(name => name === "Soap Shield_" + version + "_x64-setup.exe");
        if (files.length !== 1) throw Error("Expected one Windows x64 NSIS installer for " + version);
        const source = dir + files[0];
        const data = manifest(version, readFileSync(source + ".sig", "utf8"));
        const output = "dist/releases/v" + version + "/";
        mkdirSync(output, {recursive:true});
        copyFileSync(source, output + "Soap-x64-setup.exe");
        writeFileSync(output + "latest.json", JSON.stringify(data, null, 2));
        console.log("Upload both files in " + output + " to GitHub release v" + version);
    }
}
