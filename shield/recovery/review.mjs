import {apply,plan,preview,records} from "./guard.mjs";
const get=id=>document.getElementById(id);
const check=get("check"), input=get("input"), confirm=get("confirm"), commit=get("apply"), result=get("result");
let snapshot, busy=false;
function reset() {
    snapshot=null;
    get("details").hidden=true;
    commit.disabled=true;
    confirm.value="";
}
function lock(value) {
    busy=value;
    input.disabled=check.disabled=value;
    for(const b of get("records").querySelectorAll("button")) b.disabled=value;
}
function list() {
    const box=get("records");
    box.replaceChildren();
    try {
        const rows=records(localStorage);
        if(!rows.length) box.textContent="No recovery records.";
        for (const r of rows) {
            const label=document.createElement("pre");
            label.textContent=[r.p.name,r.p.version,r.p.id,r.state,new Date(r.at).toLocaleString()].join("\n");
            box.append(label);
            if(r.state==="disabled") {
                const b=document.createElement("button");
                b.textContent="Review restore";
                b.onclick=()=>review(r.raw,true);
                box.append(b);
            }
        }
    } catch(e) { box.textContent=e.message; }
}
async function review(raw,restore) {
    if(busy)return;
    lock(true);reset();result.textContent="";
    try {
        const p=plan(raw);
        snapshot=await preview(chrome,localStorage,raw,restore);
        get("title").textContent=restore?"Restore extension?":"Disable extension?";
        get("summary").textContent=[p.name,p.version,p.id,p.rule,restore?
            "Only restore an extension you trust. Its permissions and unwanted behaviour may return.":
            "The enabled state will be backed up before disabling. A name match may be a false positive."].join("\n");
        get("label").textContent=restore?"Type RESTORE to enable":"Type DISABLE to disable";
        get("details").hidden=false;
        confirm.focus();
    } catch(e) { result.textContent=e instanceof SyntaxError?"Invalid plan. Copy it again from Soap.":e.message; }
    finally { lock(false); }
}
check.onclick=()=>review(input.value.trim(),false);
input.oninput=reset;
confirm.oninput=()=>{commit.disabled=!snapshot || confirm.value!==(snapshot.restore?"RESTORE":"DISABLE");};
commit.onclick=async()=>{
    if(busy||!snapshot||commit.disabled)return;
    const saved=snapshot,typed=confirm.value;
    lock(true);reset();
    try {
        await apply(chrome,localStorage,saved,typed);
        result.textContent=saved.restore?"Enabled state restored and verified.":"Disabled and verified. Keep this companion for recovery.";
        input.value="";
    } catch(e){ result.textContent=e.message+" Verify the current state in Chrome."; }
    finally { list();lock(false); }
};
window.addEventListener("storage",()=>{reset();list();});
list();
