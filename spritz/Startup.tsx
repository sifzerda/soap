import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../src/components/ui/Panel";
import { filterStartup, type StartupItem } from "./startupFilter";

type Inventory = { items: StartupItem[]; partial: boolean };
const control = "rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-50";

export default function Startup({ busy, onBusy }: { busy: boolean; onBusy: (value:boolean)=>void }) {
    const [report, show] = useState<Inventory | null>(null);
    const [query, search] = useState("");
    const [state, filter] = useState("");
    const [error, fail] = useState("");
    async function run(settings: boolean) {
        if (busy) return;
        onBusy(true);
        fail("");
        try {
            if (settings) await invoke("startup_settings");
            else show(await invoke<Inventory>("startup_inventory"));
        } catch (e) { fail(String(e)); }
        finally { onBusy(false); }
    }
    const rows = filterStartup(report?.items ?? [], query, state);
    return <div className="mx-auto max-w-5xl space-y-4">
        <Panel>
            <h2 className="text-xl font-semibold">Startup manager</h2>
            <p className="my-3 text-sm text-muted">Review Run entries and Startup folders for your account and all users. Open Windows Startup Apps to check whether a listed app is enabled and turn it on or off.</p>
            <div className="flex flex-wrap gap-2">
                <button className={control} disabled={busy} onClick={()=>run(false)}>{busy ? "Working…" : report ? "Refresh entries" : "Review entries"}</button>
                <button className={control} disabled={busy} onClick={()=>run(true)}>Open Windows Startup Apps ↗</button>
            </div>
            {error && <p role="alert" className="mt-3">{error}</p>}
        </Panel>
        {report && <Panel>
            <div className="flex flex-wrap items-center gap-3">
                <input type="search" className={control} placeholder="App, path or publisher" aria-label="Search startup entries" value={query} onChange={e=>search(e.target.value)}/>
                <select aria-label="Executable status" className={control} value={state} onChange={e=>filter(e.target.value)}>
                    <option value="">All targets</option>
                    {["Found","Missing","Unknown"].map(s=><option key={s}>{s}</option>)}
                </select>
                <span className="text-sm">{rows.length} of {report.items.length} entries</span>
            </div>
            <p className="my-3 text-sm text-muted">Status describes the executable path. Shortcuts and ambiguous commands stay unknown. Publisher names come from matching installed app records and are unverified.</p>
            {report.partial && <p role="status" className="my-3">Partial list. Some entries were inaccessible or exceeded the review limit.</p>}
            {!rows.length && <p>No matching entries.</p>}
            {rows.map((row,i)=><article className="border-t border-border py-4" key={i}>
                <div className="flex items-start justify-between gap-3"><strong className="break-all">{row.name}</strong>
                    <span className={row.state === "Missing" ? "text-amber-400" : "text-muted"}>{row.state}</span></div>
                <p className="my-1 break-all text-sm text-muted">{row.source} · {row.publisher || "Publisher unavailable"}</p>
                {row.path && <p className="select-text break-all text-sm">{row.path}</p>}
            </article>)}
        </Panel>}
    </div>;
}
