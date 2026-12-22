import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../ui/Panel";
import useExclusions from "../../store/useExclusions";
import { filterLaunches, type Launch } from "../../utils/launchReview";

interface Report {
    items: Launch[];
    partial: boolean;
    excluded: number;
    tasks: number;
    unavailable: boolean;
    unsupported: number;
}
const control = "rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-50";
export default function LaunchReview() {
    const exclusions = useExclusions(s=>s.rules);
    const [report,show] = useState<Report|null>(null);
    const [busy,wait] = useState(false);
    const [error,fail] = useState("");
    const [query,search] = useState("");
    const [kind,filter] = useState("flags");
    const [limit,expand] = useState(25);
    const rows = useMemo(()=>filterLaunches(report?.items ?? [],kind,query),[report,kind,query]);
    async function review() {
        if (busy) return;
        wait(true); show(null); fail(""); search(""); filter("flags"); expand(25);
        try { show(await invoke<Report>("review_launches",{exclusions})); }
        catch(e) { fail(String(e)); }
        finally { wait(false); }
    }
    return <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Startup and scheduled tasks</h2>
            <button className={control+" text-accent"} disabled={busy} onClick={review}>{busy ? "Reviewing…" : "Review startup and tasks"}</button>
        </div>
        <p className="my-3 text-sm text-muted">Read-only review of Run entries, Startup folders and local scheduled executable actions. Uses Windows PowerShell to query Task Scheduler. Arguments are omitted. No listed program is launched.</p>
        {error && <p role="alert">{error}</p>}
        {report && <>
            <p role="status" className="text-sm">{report.items.filter(r=>r.reasons.length).length} to review · {report.tasks} tasks checked · {report.items.length} entries and actions · {report.excluded} excluded · {report.unsupported} unsupported actions</p>
            {report.unavailable && <p className="my-2 text-amber-400">Task Scheduler unavailable or timed out. Only startup results are shown.</p>}
            {report.partial && <p className="my-2 text-amber-400">Partial results. A limit was reached or some entries were inaccessible.</p>}
            <div className="my-3 flex flex-wrap gap-3">
                <input type="search" className={control} placeholder="Name, path or reason" aria-label="Search startup and tasks" value={query} onChange={e=>{search(e.target.value);expand(25);}}/>
                <select className={control} value={kind} aria-label="Filter startup and tasks" onChange={e=>{filter(e.target.value);expand(25);}}>
                    <option value="flags">Needs review</option><option value="all">All entries</option>
                    <option value="tasks">Scheduled actions</option><option value="startup">Startup entries</option>
                    <option value="missing">Missing targets</option><option value="unknown">Unresolved targets</option>
                </select>
            </div>
            <p className="mb-3 text-sm text-muted">A warning is a reason to investigate. Updates can leave stale entries or use temporary folders. Unknown includes shortcuts, indirect launches and paths that could not be checked. Startup registration alone does not show whether an item is enabled.</p>
            {!rows.length && <p>No matching entries in the reviewed set.</p>}
            {rows.slice(0,limit).map((r,i)=><article key={i} className="space-y-1 border-t border-border py-3 text-sm">
                <p className="text-muted">{r.source}{r.enabled===null ? "" : r.enabled ? " · Enabled" : " · Disabled"} · Target {r.state.toLowerCase()}</p>
                <strong className="select-text break-all">{r.name}</strong>
                {r.path && <p className="select-text break-all text-muted">{r.path}</p>}
                {r.reasons.map(reason=><p className="text-amber-400" key={reason}>{reason}</p>)}
                {r.indicator && <p>Check catalogue entry {r.indicator} above.</p>}
            </article>)}
            {rows.length>limit && <button className={control} onClick={()=>expand(limit+25)}>Show more</button>}
        </>}
    </Panel>;
}
