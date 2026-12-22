// Explicit online checks. Never install dependencies or apply automatic fixes.
import {spawnSync} from "node:child_process";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
const root = fileURLToPath(new URL("../",import.meta.url));
function run(cwd,tool,args) {
    const r = spawnSync(tool,args,{cwd,stdio:"inherit"});
    if(r.error) console.error(r.error.message);
    if(r.status!==0) {
        process.exitCode=1;
        console.error("Check failed or incomplete in",cwd);
    }
}
if(process.platform==="win32") {
    run(root,join(process.env.SystemRoot,"System32","cmd.exe"),["/d","/c","npm audit --audit-level=moderate"]);
} else run(root,"npm",["audit","--audit-level=moderate"]);
for(const dir of ["src-tauri","spritz/src-tauri"]) {
    const cwd=join(root,dir);
    if(!existsSync(join(cwd,"Cargo.lock"))) {
        console.error("Missing lockfile in",dir);
        process.exitCode=1;
        continue;
    }
    console.log("Checking",dir);
    run(cwd,"cargo",["audit"]);
}
