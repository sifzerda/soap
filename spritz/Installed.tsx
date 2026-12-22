import { control } from "../src/components/ui/controlStyles";
import type { ToolProps } from "../src/utils/spritzNavigation";
import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../src/components/ui/Panel";
import { formatBytes } from "../src/utils/formatBytes";
import { programs, dateLabel, followUp, routeRows, profileName, type Program } from "./installedFilter";

type Report = { items: Program[]; partial: boolean };

export default function Installed({busy,onBusy,review}: ToolProps & { review: (name: string) => void }) {
    const [report, show] = useState<Report|null>(null);
    const [query, search] = useState("");
    const [scope, filter] = useState("");
    const [sort, order] = useState("name");
    const [message, notify] = useState("");
    const [limit, expand] = useState(30);
    const [route,setRoute] = useState("");
    const [target,track] = useState<Program|null>(null);
    const [checked,mark] = useState(false);
    const rows = useMemo(()=>routeRows(programs(report?.items ?? [],query,scope,sort),route),[report,query,scope,sort,route]);
    const state = checked && target && report ? followUp(target,report.items,report.partial) : "pending";
    const profile = target ? profileName(target.name) : "";
    const { estimated, unknown } = useMemo(() => {
        let estimated = 0, unknown = 0;
        for (const row of rows) {
            if (row.bytes == null) unknown++;
            else estimated += row.bytes;
        }
        return { estimated, unknown };
    }, [rows]);
    async function run(item?:Program) {
        if (busy) return;
        onBusy(true);
        mark(false);
        if (item) track(item);
        notify("");
        let outcome = "";
        try {
            if (item && !item.product) {
                await invoke("installed_settings");
                notify("Find "+item.name+" in Windows Installed Apps and choose Uninstall. Refresh this list when finished.");
                return;
            }
            if (item) {
                outcome = await invoke<string>("uninstall_msi",{product:item.product,name:item.name});
                notify(outcome);
            }
            show(await invoke<Report>("installed_apps"));
            mark(true);
            expand(30);
        } catch(e) { notify([outcome,String(e)].filter(Boolean).join(" ")); }
        finally { onBusy(false); }
    }
    return <div className="mx-auto max-w-5xl space-y-4">
        <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">Application uninstaller</h2>
                <button disabled={busy} className={control} onClick={()=>run()}>{busy ? "Working…" : report ? "Refresh" : "List installed apps"}</button>
            </div>
            <p className="my-3 text-sm text-muted">Review registered desktop apps. Sizes are estimates. Eligible Windows Installer entries require confirmation. For other apps, choose the program in Windows Settings.</p>
            <p className="mb-3 text-sm text-muted">Microsoft entries, shared component names and unknown publishers use Windows Settings. Close the application and save your work first.</p>
            {target && <div className="my-3 space-y-2 rounded-lg border border-border p-3 text-sm">
                <strong>Follow-up · <bdi>{target.name}</bdi></strong>
                <p role="status">{state==="pending" ? "Finish in Windows, then refresh the inventory." :
                    state==="unknown" ? "Inventory incomplete. Check Windows Installed Apps before proceeding." :
                    state==="present" ? "A matching entry is still registered." :
                    "No matching entry in the refreshed inventory. Portable copies may still exist."}</p>
                {state==="absent" && profile && <button className={control} disabled={busy} onClick={()=>review(profile)}>Review possible {profile} leftovers</button>}
                {state==="absent" && !profile && <p>No supported cache profile for this application.</p>}
                <button className={control} disabled={busy} onClick={()=>track(null)}>Dismiss</button>
            </div>}
            {message && <p role="status" className="break-all">{message}</p>}
            {report && <>
                <div className="flex flex-wrap items-center gap-2">
                    <input aria-label="Search apps" type="search" placeholder="Name, publisher or version" value={query} onChange={e=>{search(e.target.value);expand(30);}} className={control}/>
                    <select className={control} aria-label="Installation scope" value={scope} onChange={e=>{filter(e.target.value);expand(30);}}>
                        <option value="">All scopes</option><option>Current user</option><option>All users</option>
                    </select>
                    <select className={control} aria-label="Removal method" value={route} onChange={e=>{setRoute(e.target.value);expand(30);}}>
                        <option value="">All methods</option><option value="msi">Windows Installer</option><option value="settings">Windows Settings</option>
                    </select>
                    <select className={control} aria-label="Sort applications" value={sort} onChange={e=>order(e.target.value)}>
                        <option value="name">Name</option><option value="size">Largest first</option><option value="date">Newest first</option>
                    </select>
                    <span className="text-sm">{rows.length} of {report.items.length} entries</span>
                </div>
                <p className="mt-2 text-sm text-muted">Filtered estimates · {formatBytes(estimated)} · {unknown} unknown sizes</p>
                {report.partial && <p role="status">Some entries were inaccessible or exceeded the review limit.</p>}
            </>}
        </Panel>
        {report && <Panel>
            {!rows.length && <p>No matching desktop applications.</p>}
            {rows.slice(0,limit).map((item,i)=><article key={i} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
                <div className="min-w-0 flex-1 break-all">
                    <strong>{item.name}</strong> {item.version}
                    <p className="text-sm text-muted">{item.publisher || "Publisher unavailable"} · {item.scope}</p>
                    <p className="text-sm text-muted">{item.bytes == null ? "Size unavailable" : formatBytes(item.bytes)} · Installed or serviced {dateLabel(item.date) || "—"}</p>
                </div>
                <button disabled={busy} className={control} onClick={()=>run(item)}>{item.product ? "Review uninstall…" : "Open Installed Apps ↗"}</button>
            </article>)}
            {rows.length > limit && <button className={control} onClick={()=>expand(limit+30)}>Show more</button>}
        </Panel>}
    </div>;
}
