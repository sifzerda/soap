// src/pages/Quarantine.tsx

import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../components/ui/Panel";
import { MoveAction } from "../components/MoveAction";
import { formatBytes } from "../utils/formatBytes";
import { intervals, reviewDue, reviewInterval } from "../utils/retention";

interface Item {
    id: string;
    time: number;
    finding: { path: string; hash: string; size: number; name: string };
}
interface Removal { item: Item; time: number; status: string }

const key = "soap-review-days";
const field = "rounded-lg border border-border bg-background px-3 py-2";

function Actions({ item, refresh }: { item: Item; refresh: () => void }) {
    const [text, setText] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const { id, finding } = item;

    async function remove() {
        if (busy || text !== "DELETE") return;
        setBusy(true);
        setError("");
        try {
            await invoke("remove_quarantined", { id, hash: finding.hash, confirmation: text });
            refresh();
        } catch (reason) {
            setError(String(reason));
            setText("");
            setBusy(false);
        }
    }

    if (text === null) return <div className="flex flex-wrap items-start justify-between gap-3">
        <MoveAction request={{ id }} path={finding.path} refresh={refresh} />
        <button className={field + " text-red-400"} onClick={() => setText("")}>Remove permanently</button>
    </div>;

    return <div className="space-y-3 rounded-lg border border-red-400/50 p-4">
        <p className="text-red-400">This deletes the quarantined file. Soap cannot restore it afterward.</p>
        <p>The audit history keeps its original path, detection name, hash and timestamps.</p>
        <label className="block">Type DELETE to confirm
            <input autoFocus autoComplete="off" disabled={busy} className={field + " ml-2 w-32"} value={text} onChange={e => setText(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-red-400">{error}</p>}
        <button disabled={busy || text !== "DELETE"} className="rounded-lg bg-red-700 px-3 py-2 text-white disabled:opacity-40" onClick={remove}>
            {busy ? "Verifying…" : "Delete permanently"}
        </button>
        <button disabled={busy} className="ml-4" onClick={() => { setError(""); setText(null); }}>Cancel</button>
    </div>;
}

export default function Quarantine() {
    const [items, setItems] = useState<Item[] | null>(null);
    const [history, setHistory] = useState<Removal[]>([]);
    const [days, setDays] = useState(() => reviewInterval(localStorage.getItem(key)));
    const [error, setError] = useState("");
    const [logError, setLogError] = useState("");
    const [revision, setRevision] = useState(0);
    const refresh = () => setRevision(n => n + 1);

    useEffect(() => {
        let active = true;
        setError("");
        setLogError("");
        setItems(null);
        setHistory([]);
        invoke<Item[]>("list_quarantine").then(rows => {
            if (active) setItems(rows);
        }).catch(reason => { if (active) setError(String(reason)); }).then(async () => {
            if (!active) return;
            try {
                const rows = await invoke<Removal[]>("removal_history");
                if (active) setHistory(rows);
            } catch (reason) {
                if (active) setLogError(String(reason));
            }
        });
        return () => { active = false; };
    }, [revision]);

    return <Panel className="space-y-4 p-5 text-sm">
        <div className="flex justify-between">
            <h2 className="text-lg font-semibold">Quarantine</h2>
            <button className="text-accent" onClick={refresh}>Refresh</button>
        </div>
        <p className="text-muted">Expand a finding in History to move it here. Files remain potentially dangerous. Never open them directly.</p>
        <label className="block">Review quarantined files
            <select className={field + " ml-2"} value={days} onChange={e => {
                localStorage.setItem(key, e.target.value);
                setDays(reviewInterval(e.target.value));
            }}>
                {intervals.map(n => <option key={n} value={n}>{n ? "After " + n + " days" : "No reminder"}</option>)}
            </select>
        </label>
        <p className="text-xs text-muted">Older items are flagged here for review. Files stay until you restore or remove them.</p>
        {error ? <p role="alert" className="text-red-400">{error}</p> : !items ? <p>Loading…</p> : !items.length && <p>No files in quarantine.</p>}
        {items?.map(item => <article key={item.id} className="space-y-2 break-all rounded-lg border border-border bg-background p-4">
            <strong>{item.finding.name}</strong>
            {reviewDue(item.time, days) && <span className="ml-3 text-amber-400">Due for review</span>}
            <p className="text-muted">{new Date(item.time).toLocaleString()} · {formatBytes(item.finding.size)}</p>
            <p className="selectable"><bdi>{item.finding.path}</bdi></p>
            <p className="selectable font-mono text-xs text-muted">SHA-256 · {item.finding.hash}</p>
            <Actions item={item} refresh={refresh} />
        </article>)}
        <details className="border-t border-border pt-4">
            <summary className="cursor-pointer font-semibold">Removal history ({history.length})</summary>
            {logError && <p role="alert">{logError}</p>}
            {history.map(({ item, time, status }) => <div key={item.id + "-" + time} className="selectable mt-3 space-y-1 break-all">
                <strong>{status} · {new Date(time).toLocaleString()}</strong>
                <p>{item.finding.name} · <bdi>{item.finding.path}</bdi></p>
                <p className="font-mono text-xs text-muted">{item.finding.hash}</p>
            </div>)}
        </details>
    </Panel>;
}
