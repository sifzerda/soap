import { control } from "../src/components/ui/controlStyles";
import type { ToolProps } from "../src/utils/spritzNavigation";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../src/components/ui/Panel";
import Cleanup from "../src/pages/Cleanup";
import { useCleanupExclusions } from "../src/store/useExclusions";
import { formatBytes } from "../src/utils/formatBytes";

type Cache = { id:string; browser:string; kind:string; running:boolean|null };
type Row = {
    name:string;
    usage:{ folder:string; bytes:number; files:number; partial:boolean; skipped:number };
    configs:{ name:string; bytes:number }[];
    caches:Cache[];
};
type Report = { rows:Row[]; incomplete:boolean; skipped:number };

export default function Leftovers({busy,onBusy,profile}: ToolProps & { profile: string }) {
    const rules = useCleanupExclusions(s=>s.rules);
    const [report,show] = useState<Report|null>(null);
    const [query,search] = useState(profile);
    const [selected,select] = useState("");
    const [error,fail] = useState("");
    const [working,wait] = useState(false);
    async function inspect() {
        if (busy) return;
        onBusy(true); wait(true); fail(""); select(""); show(null);
        try {
            show(await invoke<Report>("review_leftovers",{exclusions:rules}));
        } catch(e) { fail(String(e)); }
        finally { wait(false); onBusy(false); }
    }
    const rows = (report?.rows ?? []).filter(r=>r.name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a,b)=>b.usage.bytes-a.usage.bytes);
    const cache = rows.flatMap(row=>row.caches).find(c=>c.id===selected);
    return <div className="mx-auto max-w-5xl space-y-4">
        <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">Possible leftovers</h2>
                <button disabled={busy} className={control} onClick={inspect}>{working ? "Checking…" : report ? "Refresh estimates" : "Check profiles"}</button>
            </div>
            <p className="mt-3 text-sm text-muted">Checks standard roaming profiles for Discord, Slack, Visual Studio Code, GitHub Desktop, Obsidian, Postman, Notion and Figma. Portable or custom installations may still use these folders.</p>
            <p className="mt-2 text-sm text-muted">Folder estimates include settings and other data. Only recognised cache entries can be recycled. Refresh after cleanup to update estimates.</p>
            <div className="mt-3 flex flex-wrap gap-2">
                <input type="search" disabled={busy} className={control} aria-label="Filter profiles" placeholder="Filter profiles" value={query}
                    onChange={e=>{search(e.target.value);select("");}}/>
                {query && <button className={control} disabled={busy} onClick={()=>{search("");select("");}}>Show all profiles</button>}
            </div>
            {query && !report && <p className="mt-2 text-sm">Choose Check profiles to inspect supported locations and filter the results.</p>}
            {error && <p role="alert" className="mt-3">{error}</p>}
            {report && <div role="status" className="mt-3 text-sm">
                {report.incomplete && <p>Installation or process checks were incomplete. Review only.</p>}
                {report.skipped > 0 && <p>Excluded or unavailable profiles · {report.skipped}</p>}
                {!rows.length && <p>No matching candidates in the profiles checked.</p>}
                {!!rows.length && <p>{rows.length} matching profiles · {formatBytes(rows.reduce((n,r)=>n+r.usage.bytes,0))} estimated total including retained data.</p>}
            </div>}
        </Panel>
        {rows.map(({name,usage,configs,caches})=><Panel key={name}>
            <div className="flex flex-wrap justify-between gap-2"><strong>{name}</strong><span>{formatBytes(usage.bytes)} · {usage.files.toLocaleString()} files</span></div>
            <p className="my-2 select-text break-all text-sm text-muted">{usage.folder}</p>
            {(usage.partial || usage.skipped > 0) && <p className="text-sm">Incomplete estimate · {usage.skipped} skipped entries</p>}
            {configs.length > 0 && <details className="my-3 text-sm">
                <summary className="cursor-pointer">Settings retained · {configs.length} recognised files</summary>
                {configs.map(file=><p key={file.name} className="mt-2">{file.name} · {formatBytes(file.bytes)}</p>)}
            </details>}
            {!caches.length && <p className="text-sm text-muted">No cache available for cleanup.</p>}
            <div className="mt-3 flex flex-wrap gap-2">{!report?.incomplete && caches.map(c=><button key={c.id} disabled={busy} aria-pressed={selected===c.id}
                className={control+" aria-pressed:text-accent"} onClick={()=>select(selected===c.id ? "" : c.id)}>Review {c.kind.toLowerCase()}</button>)}</div>
            {!report?.incomplete && cache && caches.some(c=>c.id===cache.id) && <div className="mt-4"><Cleanup key={cache.id} cache={cache} busy={busy} onBusy={onBusy}/></div>}
        </Panel>)}
    </div>;
}
