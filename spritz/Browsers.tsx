import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../src/components/ui/Panel";
import Cleanup from "../src/pages/Cleanup";
import { useCleanupExclusions as useExclusions } from "../src/store/useExclusions";

interface Cache {
    id: string;
    browser: string;
    profile: string;
    kind: string;
    running: boolean | null;
}

export default function Browsers({ applications, busy, onBusy }: {applications: boolean; busy: boolean; onBusy: (busy: boolean) => void}) {
    const [rows, setRows] = useState<Cache[]>([]);
    const [choice, choose] = useState("");
    const [message, setMessage] = useState("");
    const [refresh, reload] = useState(0);
    const rules = useExclusions(s => s.rules);
    useEffect(() => {
        let active = true;
        setRows([]); choose(""); setMessage("Looking for local caches…");
        invoke<Cache[]>("browser_caches", { applications, exclusions: rules }).then(result => {
            if (!active) return;
            setRows(result);
            choose(result[0]?.id ?? "");
            setMessage(result.length ? "" : "No supported cache folders found. Check your exclusions or check whether this installation uses a standard cache folder.");
        }).catch(error => { if (active) setMessage(String(error)); });
        return () => { active = false; };
    }, [rules,refresh,applications]);
    const selected = rows.find(r => r.id === choice);
    return <div className="space-y-4 text-sm">
        <Panel>
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{applications ? "Application caches" : "Browser caches"}</h2>
                <button className="text-accent" disabled={busy} onClick={() => reload(n => n + 1)}>Refresh</button>
            </div>
            {applications ? <div className="my-3 space-y-2 text-muted">
                <p>Review cached web resources and compiled scripts. The app may download or rebuild them next time it opens.</p>
                <p>Checks standard desktop cache folders for Discord, Slack, Visual Studio Code, GitHub Desktop, Obsidian, Postman, Notion and Figma.</p>
                <p>Only detected folders appear below. Close the app, including its tray process, before recycling.</p>
            </div> : <p className="my-3 text-muted">Checks standard local cache folders for Chrome, Edge, Firefox, Brave, Opera and Vivaldi. Close the selected browser before recycling files.</p>}
            {message && <p role="status">{message}</p>}
            {selected && <>
                <select className="w-full rounded-lg border border-border bg-background p-3" aria-label={applications ? "Application and cache" : "Browser, profile and cache"}
                    value={choice} disabled={busy} onChange={e => choose(e.target.value)}>
                    {rows.map(row => <option key={row.id} value={row.id}>{row.browser} · {row.profile} · {row.kind}</option>)}
                </select>
                <p className="mt-3" role="status">{selected.running === false ? "No matching process detected at last refresh." :
                    selected.running ? "Application running. Preview only until you close it and refresh." : "Process status unavailable. Preview only."}</p>
            </>}
            {!applications && <details className="mt-4 text-muted">
                <summary className="cursor-pointer text-accent">Cookies, site permissions and history</summary>
                <p className="mt-3">Use the browser’s own privacy settings in the intended profile. Spritz leaves all cookies, login data, browsing history, download history and autofill untouched.</p>
                <p className="mt-2">In your browser, press Ctrl + Shift + Delete to review available categories and the time range. Check sync settings first. Cookie removal can sign you out and history changes may affect other devices.</p>
                <p className="mt-2">To keep specific sites signed in, manage individual sites through the browser’s site data settings instead of clearing all cookies.</p>
            </details>}
        </Panel>
        {selected && <Cleanup key={selected.id} onBusy={onBusy} cache={selected} />}
    </div>;
}
