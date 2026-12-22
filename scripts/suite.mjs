import { tmpdir } from "node:os";
import { checkReleaseConfig } from "./release-config.mjs";
import { mkdtempSync, rmSync, existsSync, mkdirSync, readFileSync, copyFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const spritz = join(root, "spritz");
const out = join(root, "installer", "out");
const cli = join(root, "node_modules/@tauri-apps/cli/tauri.js");
const execute = (cwd, file, args) => execFileSync(file, args, { cwd, stdio:"inherit" });
const tauri = (cwd, ...args) => execute(cwd, process.execPath, [cli, ...args]);
const cargo = (cwd, ...args) => execute(cwd, "cargo", [...args, "--manifest-path", "src-tauri/Cargo.toml"]);
const mode = process.argv[2];
if (!["dev","verify","build","combined","frontends"].includes(mode)) throw Error("Choose dev, combined, frontends, verify or build.");
const combined = ["--features","combined","--config","src-tauri/combined.conf.json"];
process.env.VITE_SOAP_SUITE = mode === "combined" ? "1" : "0";
if (mode === "combined") {
    tauri(root, "dev", ...combined);
} else if (mode === "dev") {
    tauri(spritz, "dev");
} else {
    if (mode === "build" && (process.platform !== "win32" || process.arch !== "x64" ||
        process.env.CARGO_TARGET_DIR || process.env.CARGO_BUILD_TARGET)) {
        throw Error("Use native x64 Windows and the default Cargo output folders.");
    }
    checkReleaseConfig();
    execute(root, process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", "spritz"]);
    execute(spritz, process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "build"]);
    if (mode !== "build") {
        // Verify combined assets without replacing the Shield distribution.
        const temp = mkdtempSync(join(tmpdir(), "soap-combined-"));
        try {
            execFileSync(process.execPath, [join(root, "node_modules/vite/bin/vite.js"),
                "build", "--outDir", temp, "--emptyOutDir"], {
                cwd: root, stdio: "inherit", env: { ...process.env, VITE_SOAP_SUITE: "1" },
            });
            if (!statSync(join(temp, "index.html")).size) throw Error("Missing combined frontend.");
        } finally {
            rmSync(temp, { recursive: true, force: true });
        }
    }
    if (mode === "frontends") process.exit(0);
    cargo(spritz, "test", "--locked");
    cargo(spritz, "clippy", "--locked", "--all-targets");
    cargo(root, "test", "--features","combined","--locked");
    cargo(root, "clippy", "--features","combined","--locked","--all-targets");
    if (mode === "build") {
        mkdirSync(out, {recursive:true});
        for (const [name, cwd] of [["Shield",root], ["Spritz",spritz], ["Combined",root]]) {
            const both = name === "Combined";
            process.env.VITE_SOAP_SUITE = both ? "1" : "0";
            const product = both ? "Soap" : "Soap "+name;
            const version = JSON.parse(readFileSync(join(cwd,"src-tauri/tauri.conf.json"),"utf8")).version;
            const started = Date.now();
            tauri(cwd, "build", "--bundles", "nsis", ...(both ? combined : []), "--", "--locked");
            const dir = join(cwd,"src-tauri/target/release/bundle/nsis");
            const files = readdirSync(dir).filter(file => file === product+"_"+version+"_x64-setup.exe");
            if (files.length !== 1 || statSync(join(dir, files[0])).mtimeMs < started - 3000)
                throw Error("Expected a freshly built x64 NSIS installer for " + name);
            copyFileSync(join(dir,files[0]), join(out,name+"-setup.exe"));
        }
        const candidates = [process.env.MAKENSIS,
            ...[process.env.LOCALAPPDATA,process.env.APPDATA].filter(Boolean).map(p => join(p,"tauri","NSIS","makensis.exe")),
            ...[process.env["ProgramFiles(x86)"],process.env.ProgramFiles].filter(Boolean).map(p => join(p,"NSIS","makensis.exe"))];
        const compiler = candidates.find(p => p && existsSync(p)) || "makensis.exe";
        execute(resolve(root,"installer"), compiler, ["Suite.nsi"]);
        console.log("Combined setup:", join(out,"Soap-Setup.exe"));
    }
}
