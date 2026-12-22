import {copyFileSync,existsSync,mkdirSync,mkdtempSync,rmSync,statSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const candidates=[process.env.MAKENSIS,
    ...[process.env.LOCALAPPDATA,process.env.APPDATA].filter(Boolean).map(d=>join(d,"tauri","NSIS","makensis.exe")),
    ...[process.env["ProgramFiles(x86)"],process.env.ProgramFiles].filter(Boolean).map(d=>join(d,"NSIS","makensis.exe"))];
const compiler=candidates.find(path=>path && existsSync(path));
const temp=mkdtempSync(join(tmpdir(),"soap-wrapper-"));
try {
    const cwd=join(temp,"installer");
    const out=join(cwd,"out");
    mkdirSync(out,{recursive:true});
    mkdirSync(join(temp,"src-tauri","icons"),{recursive:true});
    copyFileSync(join(root,"src-tauri","icons","icon.ico"),join(temp,"src-tauri","icons","icon.ico"));
    for(const file of ["Suite.nsi","Maintenance.nsh","ClamAV.nsh"])
        copyFileSync(join(root,"installer",file),join(cwd,file));
    for(const name of ["Shield","Combined","Spritz"])
        writeFileSync(join(out,name+"-setup.exe"),"Compile-only placeholder.");
    execFileSync(compiler?resolve(compiler):"makensis",["Suite.nsi"],{cwd,stdio:"inherit"});
    if(!statSync(join(out,"Soap-Setup.exe")).size) throw Error("Empty installer output.");
    console.log("Wrapper compiled. No installer was run or retained.");
} finally { rmSync(temp,{recursive:true,force:true}); }
