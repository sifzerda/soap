import { checkReleaseConfig } from "./release-config.mjs";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync,statSync,mkdtempSync,renameSync,rmSync} from "node:fs";
import {join} from "node:path";
import {editions,releaseManifest} from "./edition-manifest.mjs";

const read = path=>readFileSync(path,"utf8");
const cli="node_modules/@tauri-apps/cli/tauri.js";
execFileSync(process.execPath,["scripts/release.mjs","check"],{stdio:"inherit"});
const config=JSON.parse(read("src-tauri/tauri.conf.json"));
const combined=JSON.parse(read("src-tauri/combined.conf.json"));
const version=checkReleaseConfig();
const notes=read("release-notes.txt").trim();
if (!notes || notes.length>4000 || notes.includes("\0")) throw Error("Provide 1–4000 characters in release-notes.txt.");
const endpoints=combined.plugins.updater.endpoints;
if (process.env.CARGO_TARGET_DIR || combined.productName!=="Soap" || combined.plugins.updater.pubkey!==undefined ||
    endpoints.length!==1 || endpoints[0]!=="https://github.com/sifzerda/soap/releases/latest/download/latest-combined.json")
    throw Error("Check combined edition settings and use the standard Cargo output folder.");
const base="installer/out/updates";
const output=join(base,"v"+version);
if (existsSync(output)) throw Error("Move the previous "+output+" aside before rebuilding.");
mkdirSync(base,{recursive:true});
const staging=mkdtempSync(join(base,"pending-"));
try {
    for (const edition of editions) {
        const both=edition.id==="combined";
        const overlay=both?combined:{};
        overlay.bundle={...overlay.bundle,createUpdaterArtifacts:true,targets:["nsis"]};
        const installer="src-tauri/target/release/bundle/nsis/"+edition.product+"_"+version+"_x64-setup.exe";
        const start=Date.now();
        execFileSync(process.execPath,[cli,"build","--bundles","nsis",...(both?["--features","combined"]:[]),
            "--config",JSON.stringify(overlay),"--","--locked"],
            {stdio:"inherit",env:{...process.env,VITE_SOAP_SUITE:both?"1":"0"}});
        for (const file of [installer,installer+".sig"]) {
            const info=statSync(file);
            if (!info.isFile() || !info.size || info.mtimeMs<start-1000) throw Error("Expected fresh output: "+file);
        }
        const data=releaseManifest(version,read(installer+".sig"),edition.id,notes,config.plugins.updater.pubkey);
        copyFileSync(installer,join(staging,edition.asset));
        writeFileSync(join(staging,edition.feed),JSON.stringify(data,null,2)+"\n");
    }
    renameSync(staging,output);
    console.log("Review all four assets in "+output+" before uploading to a single GitHub release v"+version);
} finally { rmSync(staging,{recursive:true,force:true}); }
