import type { ToolProps } from "../src/utils/spritzNavigation";
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../src/components/ui/Panel";
import Cleanup from "../src/pages/Cleanup";
import { useCleanupExclusions as useExclusions } from "../src/store/useExclusions";

import { filterCaches, type Cache } from "./cacheFilters";
export default function Browsers({ applications, busy, onBusy }: ToolProps & { applications: boolean }) {
    const [rows, setRows] = useState<Cache[]>([]);
    const [query,search] = useState("");
    const [kind,filter] = useState("");
    const [choice, choose] = useState("");
    const [message, setMessage] = useState("");
    const [refresh, reload] = useState(0);
    const rules = useExclusions(s => s.rules);
    useEffect(() => {
        let active = true;
        search(""); filter(""); setRows([]); choose(""); setMessage("Looking for local caches…");
        invoke<Cache[]>("browser_caches", { applications, exclusions: rules }).then(result => {
            if (!active) return;
            setRows(result);

            setMessage(result.length ? "" : "No supported cache folders found. Check your exclusions or check whether this installation uses a standard cache folder.");
        }).catch(error => { if (active) setMessage(String(error)); });
        return () => { active = false; };
    }, [rules,refresh,applications]);
    const visible = useMemo(() => filterCaches(rows, query, kind), [rows, query, kind]);
    const kinds = useMemo(() => [...new Set(rows.map(row => row.kind))].sort(), [rows]);
    const selected = visible.find(r => r.id === choice);
    return <div className="space-y-4 text-sm">
        <Panel>
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{applications ? "Application caches" : "Browser caches"}</h2>
                <button className="text-accent" disabled={busy} onClick={() => reload(n => n + 1)}>Refresh</button>
            </div>
            {applications ? <div className="my-3 space-y-2 text-muted">
                <p>Review cached web resources and compiled scripts. The app may download or rebuild them next time it opens.</p>
                <p>Checks standard desktop cache folders for Discord, Slack, Visual Studio Code, GitHub Desktop, Obsidian, Postman, Notion, Figma, VS Code Insiders, Discord Canary and Discord PTB.</p>
                <p>Only detected folders appear below. Close the app, including its tray process, before recycling.</p>
            </div> : <p className="my-3 text-muted">Checks standard local cache folders for Chrome (stable, Beta, Dev and Canary), Edge, Firefox, Brave, Opera and Vivaldi. Close the selected browser before recycling files.</p>}
            {message && <p role="status">{message}</p>}
            <p className="mb-3 text-muted">Only recognised cache files are eligible. Cookies, saved passwords, history and settings are outside this preview. Switching filters or profiles clears the selection.</p>
            {!!rows.length && <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                    <input aria-label="Search caches" type="search" disabled={busy} placeholder="Application or profile" value={query}
                        className="min-w-0 flex-1 rounded-lg border border-border bg-background p-2"
                        onChange={e=>{choose("");search(e.target.value);}}/>
                    <select aria-label="Cache category" disabled={busy} value={kind} className="rounded-lg border border-border bg-background p-2"
                        onChange={e=>{choose("");filter(e.target.value);}}>
                        <option value="">All categories</option>
                        {kinds.map(k=><option key={k}>{k}</option>)}
                    </select>
                    <span role="status">{visible.length} of {rows.length} caches</span>
                </div>
                <select className="w-full rounded-lg border border-border bg-background p-3" aria-label={applications ? "Application and cache" : "Browser, profile and cache"}
                    value={choice} disabled={busy} onChange={e => choose(e.target.value)}>
                    <option value="">Choose a cache to preview</option>
                    {visible.map(row => <option key={row.id} value={row.id}>{row.browser} · {row.profile} · {row.kind}</option>)}
                </select>
                {!visible.length && <p>No matching caches. Clear the search or change category.</p>}
            </div>}
            {selected && <>
                <p className="mt-3" role="status">{selected.running === false ? "No matching process detected at last refresh." :
                    selected.running ? "Application running. Preview only until you close it and refresh." : "Process status unavailable. Preview only."}</p>
            </>}
            {!applications && <details className="mt-4 text-muted">
                <summary className="cursor-pointer text-accent">Cookies, site permissions and history</summary>
                <p className="mt-3">Use the browser’s own privacy settings in the intended profile. This cache tab leaves cookies and history untouched. For Chrome, use the Privacy tab to prepare a separate cleanup.</p>
                <p className="mt-2">In your browser, press Ctrl + Shift + Delete to review available categories and the time range. Check sync settings first. Cookie removal can sign you out and history changes may affect other devices.</p>
                <p className="mt-2">To keep specific sites signed in, manage individual sites through the browser’s site data settings instead of clearing all cookies.</p>
            </details>}
        </Panel>
        {selected && <Cleanup key={selected.id} busy={busy} onBusy={onBusy} cache={selected} />}
    </div>;
}
