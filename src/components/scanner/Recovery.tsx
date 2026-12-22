import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useHistoryPage } from "../../hooks/useHistoryPage";
import useAppStore from "../../store/useAppStore";
import useReviews from "../../store/useReviews";
import { recoveryCandidates, isBlocked } from "../../utils/remediation";
import { readReport } from "../../utils/reports";

import Panel from "../ui/Panel";
import { MoveAction } from "../MoveAction";

const control="rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-50";
function SavedFiles({id}:{id:number}) {
    const [files,show]=useState<ReturnType<typeof recoveryCandidates>|null>(null);
    const [error,fail]=useState("");
    const [limit,expand]=useState(20);
    const reviews=useReviews(s=>s.reviews);

    useEffect(()=>{
        let live=true;
        invoke<string>("get_scan_report",{id}).then(raw=>{
            if (live) show(recoveryCandidates(readReport(raw).detection));
        }).catch(e=>{if(live)fail(String(e));});
        return ()=>{live=false;};
    },[id]);
    if (error) return <p role="alert">{error}</p>;
    if (!files) return <p>Reading saved report…</p>;
    return <div className="mt-3 space-y-3 text-sm">
        <p>{files.length} stored adware or potentially unwanted file findings. Review the signature and original path before confirming.</p>
        {files.slice(0,limit).map(({item,index,group,key})=><article key={index} className="space-y-2 border-t border-border py-3">
            <strong>{group} · {item.source}</strong>
            <p className="break-all"><bdi>{item.name}</bdi></p>
            <p className="select-text break-all text-muted"><bdi>{item.path}</bdi></p>
            {isBlocked(key,reviews) ? <p>Check this record in Detections. Its fingerprint is incomplete or you marked it as a suspected false positive.</p> :
                <MoveAction request={{id,index}} path={item.path}/>}
        </article>)}
        {limit<files.length && <button className={control} onClick={()=>expand(limit+20)}>Show more</button>}
    </div>;
}

function Reports() {
    const {data,error,page,pages,setPage}=useHistoryPage();
    const [selected,select]=useState(0);
    const entry=data?.entries.find(e=>e.id===selected);
    if(error) return <p role="alert">{error}</p>;
    if(!data) return <p>Loading saved scans…</p>;
    if(!data.total) return <p>No saved scans yet. Run a file scan first.</p>;
    return <>
        <div className="mt-3 flex flex-wrap gap-2">
            <select aria-label="Saved file scan" className={control} value={entry?.id ?? 0} onChange={e=>select(Number(e.target.value))}>
                <option value={0}>Choose a saved scan</option>
                {data.entries.map(e=><option key={e.id} value={e.id}>#{e.id} · {new Date(e.finished).toLocaleString()} · {e.kind}{e.cancelled?" · Partial":""}</option>)}
            </select>
            {pages>1 && <><button className={control} disabled={!page} onClick={()=>{select(0);setPage(page-1);}}>Previous</button>
                <button className={control} disabled={page+1>=pages} onClick={()=>{select(0);setPage(page+1);}}>Next</button></>}
        </div>
        {entry && <SavedFiles key={entry.id} id={entry.id}/>}
    </>;
}

export default function Recovery() {
    const [open,toggle]=useState(false);
    const go=useAppStore(s=>s.setActivePage);
    return <Panel>
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Remediation and recovery</h2>
            <button aria-expanded={open} className={control} onClick={()=>toggle(!open)}>{open?"Close review":"Review saved files"}</button>
        </div>
        <p className="my-3 text-sm text-muted">Quarantine one file at a time from a saved scan. Soap verifies the file before moving it. Browser permissions and catalogue names alone cannot trigger quarantine.</p>
        <button className={control} onClick={()=>go("quarantine")}>Verify or restore quarantined files</button>
        <details className="my-3 text-sm text-muted"><summary className="cursor-pointer">Chrome extension recovery</summary>
            <p className="my-2">For a Chrome catalogue match, copy the plan below the finding. In the matching profile, open chrome://extensions, enable Developer mode and load the unpacked shield/recovery folder from the source project. Open Soap Shield Recovery and paste the plan.</p>
            <p>Only the extension’s on/off state and identifying details are backed up locally. Keep the companion installed for recovery. Removing it deletes its records. Re-enabling unwanted software can bring back unwanted changes.</p>
        </details>
        {open && <Reports/>}
    </Panel>;
}
