import {names} from "./catalogue.mjs";

export function plan(raw) {
    if (typeof raw !== "string" || raw.length>1024) throw Error("Use a plan from Shield.");
    const p=JSON.parse(raw);
    if (!p || Object.keys(p).sort().join(",")!=="id,name,rule,version" ||
        Object.values(p).some(v=>typeof v!=="string") || !/^[a-p]{32}$/.test(p.id) ||
        !/^\d+(?:\.\d+){0,3}$/.test(p.version) || !Object.hasOwn(names,p.rule) ||
        !names[p.rule].some(n=>n.toLowerCase()===p.name.trim().replace(/ +\d{1,6}(?:\.\d{1,6}){0,3}$/,"").toLowerCase())) {
        throw Error("This plan does not match the bundled Chrome catalogue.");
    }
    return p;
}
function validate(p,entry,own) {
    if (p.id===own || entry.id!==p.id || entry.name!==p.name || entry.version!==p.version ||
        entry.type!=="extension" || entry.installType!=="normal") {
        throw Error("This extension changed, is managed or does not match. Check chrome://extensions.");
    }
    return JSON.stringify([[...(entry.permissions??[])].sort(),[...(entry.hostPermissions??[])].sort()]);
}
const key=id=>"soap-state-v1:"+id;
export function records(store) {
    const rows=[];
    for(let i=0;i<store.length;i++) {
        const k=store.key(i);
        if (!k?.startsWith("soap-state-v1:")) continue;
        const r=JSON.parse(store.getItem(k));
        const p=plan(r.raw);
        if (k!==key(p.id) || r.enabled!==true || typeof r.permissions!=="string" ||
            !["pending","disabled"].includes(r.state)) throw Error("Recovery record invalid. Review extensions manually.");
        rows.push({...r,p});
    }
    return rows;
}

export async function preview(api,store,raw,restore=false) {
    const p=plan(raw);
    const permission=await api.permissions.request({permissions:["management"]});
    if (!permission) throw Error("Permission declined. No extension changed.");
    const current=await api.management.get(p.id);
    const permissions=validate(p,current,api.runtime.id);
    const record=store.getItem(key(p.id));
    if (restore) {
        const r=records(store).find(x=>x.raw===raw);
        if (!r || r.state!=="disabled" || r.permissions!==permissions || current.enabled!==false ||
            current.mayEnable!==true || current.disabledReason==="permissions_increase")
            throw Error("Automatic recovery unavailable. Verify the extension in Chrome.");
    } else if (record || current.enabled!==true || current.mayDisable!==true) {
        throw Error("Already backed up, disabled or restricted. Check Chrome and the recovery list.");
    }
    return {raw,restore,permissions,record,time:Date.now()};
}

export async function apply(api,store,review,typed) {
    if (!review || typed!==(review.restore?"RESTORE":"DISABLE") ||
        Date.now()-review.time>120000 || review.time>Date.now()) throw Error("Confirm a fresh review.");
    const {raw,restore,record,permissions}=review;
    const p=plan(raw), k=key(p.id);
    const current=await api.management.get(p.id);
    if (validate(p,current,api.runtime.id)!==permissions || store.getItem(k)!==record ||
        current.enabled!==!restore || (restore ? current.mayEnable!==true || current.disabledReason==="permissions_increase" : current.mayDisable!==true))
        throw Error("State changed. Review again.");
    if (restore) {
        const r=records(store).find(x=>x.raw===raw);
        if (!r || r.state!=="disabled" || r.permissions!==permissions) throw Error("No matching backup.");
    } else {
        if (record!==null) throw Error("A backup already exists.");
        const pending=JSON.stringify({raw,enabled:true,state:"pending",permissions,at:Date.now()});
        store.setItem(k,pending);
        if (store.getItem(k)!==pending) throw Error("Backup verification failed.");
    }
    try {
        await api.management.setEnabled(p.id,restore);
        const after=await api.management.get(p.id);
        if (validate(p,after,api.runtime.id)!==permissions || after.enabled!==restore)
            throw Error("State not verified. Check Chrome.");
        if (restore) store.removeItem(k);
        else store.setItem(k,JSON.stringify({raw,enabled:true,state:"disabled",permissions,at:Date.now()}));
    } catch(e) {
        if (!restore) {
            const live=await api.management.get(p.id).catch(()=>null);
            if (live?.enabled===true && validate(p,live,api.runtime.id)===permissions) store.removeItem(k);
        }
        throw e;
    }
}
