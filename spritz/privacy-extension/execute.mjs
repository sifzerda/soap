import { preview } from "./plan.mjs";

export function review(raw, now=Date.now()) {
    if (!raw.trim() || raw.length>40000) throw Error("Paste a plan from Spritz.");
    const data = preview(JSON.parse(raw),now);
    if (JSON.stringify(data.plan) !== raw.trim()) throw Error("Paste the unchanged plan copied from Spritz.");
    return {...data,raw,now};
}

export async function execute(api, snapshot, raw, typed, now=Date.now()) {
    if (!snapshot || typed !== "CLEAR" || snapshot.raw !== raw || now < snapshot.now || now-snapshot.now > 300000)
        throw Error("Review the plan again and type CLEAR.");
    const {plan, cutoff, text} = review(raw,snapshot.now);
    if (text !== snapshot.text || cutoff !== snapshot.cutoff) throw Error("The review changed.");
    const permission = plan.days === null ? "browsingData" : plan.kind;
    if (!await api.permissions.request({permissions:[permission]})) throw Error("Permission declined. Nothing was cleared.");
    if (plan.kind === "history") {
        await api.history.deleteRange({startTime:0,endTime:cutoff});
        return "Chrome finished the browsing history request.";
    }
    if (plan.kind === "downloads") {
        const ids = await api.downloads.erase({state:"complete",endedBefore:new Date(cutoff).toISOString()});
        return "Completed download records removed: " + ids.length + ". Files were kept.";
    }
    const options = {since:0};
    if (plan.protect.length) options.excludeOrigins = plan.protect;
    const types = plan.kind === "cookies" ? {cookies:true} :
        {localStorage:true,indexedDB:true,cacheStorage:true,serviceWorkers:true,fileSystems:true};
    await api.browsingData.remove(options,types);
    return "Chrome finished the " + (plan.kind==="cookies"?"cookie":"site storage") + " request. Check results in browser settings.";
}
