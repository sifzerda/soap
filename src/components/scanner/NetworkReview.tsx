import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../ui/Panel";
import useExclusions from "../../store/useExclusions";
import { changes, filterSettings, type NetworkReport } from "../../utils/networkReview";

const control="rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-50";
export default function NetworkReview() {
    const rules=useExclusions(s=>s.rules);
    const [current,show]=useState<NetworkReport|null>(null);
    const [before,remember]=useState<NetworkReport|null>(null);
    const [busy,wait]=useState(false);
    const [error,fail]=useState("");
    const [term,search]=useState("");
    const [group,filter]=useState("");
    const [review,flag]=useState(false);
    const [limit,expand]=useState(25);
    const diff=useMemo(()=>current && changes(before,current),[before,current]);
    const rows=filterSettings(current?.rows ?? [],group,term,review);
    async function run() {
        if (busy) return;
        wait(true);fail("");
        try {
            const result=await invoke<NetworkReport>("review_network",{exclusions:rules});
            remember(current);show(result);expand(25);
        } catch(e) { fail(String(e)); }
        finally { wait(false); }
    }
    return <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Browser and network settings</h2>
            <button className={control+" text-accent"} disabled={busy} onClick={run}>{busy?"Checking…":current?"Check again":"Review network settings"}</button>
        </div>
        <p className="my-3 text-sm text-muted">Read-only check of saved Windows proxy and DNS settings, selected browser policies and search domains in the Hosts file. No web requests. VPNs, content filters and work policies may explain a warning.</p>
        <details className="mb-3 text-sm text-muted">
            <summary className="cursor-pointer">Coverage and next steps</summary>
            <p className="mt-2">Compare destinations with Windows network settings and the policies shown in your browser. Confirm unfamiliar settings with your administrator. A stored value may be inactive. DNS records can include disconnected adapters.</p>
            <p className="mt-2">The Hosts check covers selected Google, Bing, DuckDuckGo, Yahoo, Brave and Ecosia names. This check does not follow redirects, run proxy scripts or determine which resolver is in use.</p>
            <p className="mt-2">Check again to compare displayed values. Paths, credentials and query strings are omitted. Results are discarded when you leave this page.</p>
        </details>
        {error && <p role="alert">{error}{current && " Showing the previous check."}</p>}
        {current && <>
            <p role="status" className="text-sm">{current.rows.length} settings · {current.rows.filter(r=>r.review).length} to review</p>
            {(current.limited || current.skipped>0) && <p className="text-sm text-amber-400">Partial coverage · {current.skipped} skipped or excluded. {current.limited && "A review limit was reached."}</p>}
            {before && (diff ? <details className="my-3 text-sm">
                <summary className="cursor-pointer text-accent">Since previous check · {diff.added.length} added · {diff.removed.length} removed</summary>
                {[...diff.added,...diff.removed].map((r,i)=><p className="mt-2 break-all" key={i}>{i<diff.added.length?"Added":"Removed"} · {r.scope} · {r.field} · {r.value}</p>)}
            </details> : <p className="my-2 text-sm">Two complete checks are needed for comparison.</p>)}
            <div className="my-3 flex flex-wrap gap-3">
                <input className={control} type="search" aria-label="Search network settings" placeholder="Host, address or policy" value={term} onChange={e=>{search(e.target.value);expand(25);}}/>
                <select className={control} aria-label="Network category" value={group} onChange={e=>{filter(e.target.value);expand(25);}}>
                    <option value="">All settings</option><option>Proxy</option><option>Browser</option><option>DNS</option><option>Hosts</option>
                </select>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={review} onChange={e=>{flag(e.target.checked);expand(25);}}/>Needs review</label>
            </div>
            {!rows.length && <p>No matching settings in the checked sources.</p>}
            {rows.slice(0,limit).map((r,i)=><article key={i} className="space-y-1 border-t border-border py-3 text-sm">
                <p className="break-all text-muted">{r.group} · {r.scope} · {r.field}</p>
                <strong className="select-text break-all">{r.value}</strong>
                <p className={r.review?"text-amber-400":"text-muted"}>{r.note}</p>
            </article>)}
            {rows.length>limit && <button className={control} onClick={()=>expand(limit+25)}>Show more</button>}
        </>}
    </Panel>;
}
