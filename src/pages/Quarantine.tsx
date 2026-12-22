// src/pages/Quarantine.tsx

import PagedRows from "../components/ui/PagedRows";
import { useMemo, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../components/ui/Panel";
import { MoveAction } from "../components/MoveAction";
import { formatBytes } from "../utils/formatBytes";
import { intervals, reviewDue, reviewInterval } from "../utils/retention";

import { runBatch, confirmText, type VaultItem as Item, type Action, type BatchResult } from "../utils/quarantine";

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
    const [expanded, expand] = useState(false);
    const [history, setHistory] = useState<Removal[] | null>(null);
    const [days, setDays] = useState(() => reviewInterval(localStorage.getItem(key)));
    const [error, setError] = useState("");
    const [logError, setLogError] = useState("");
    const [revision, setRevision] = useState(0);
    const [selected, setSelected] = useState<string[]>([]);
    const [action, setAction] = useState<Action | null>(null);
    const [confirmation, setConfirmation] = useState("");
    const [progress, setProgress] = useState<number | null>(null);
    const [results, setResults] = useState<BatchResult[]>([]);
    const [summary, setSummary] = useState("");
    const stopped = useRef(false);
    const locked = useRef(false);
    const busy = progress !== null;
    const selectedIds = useMemo(() => new Set(selected), [selected]);
    const chosen = useMemo(() => items?.filter(item => selectedIds.has(item.id)) ?? [], [items, selectedIds]);
    const due = items?.filter(item => reviewDue(item.time, days)) ?? [];
    useEffect(() => () => { stopped.current = true; }, []);

    function refresh(keepResults = false) {
        if (!keepResults) { setResults([]); setSummary(""); }
        setSelected([]);
        setAction(null);
        setConfirmation("");
        setRevision(n => n + 1);
    }

    async function execute(mode: Action) {
        if (locked.current || !chosen.length) return;
        locked.current = true;
        stopped.current = false;
        setProgress(0);
        setResults([]);
        setSummary("");
        try {
            const rows = await runBatch(chosen, mode, mode === "verify" ? "" : confirmation,
                invoke, () => stopped.current, setProgress);
            setResults(rows);
            setSummary((stopped.current ? "Stopped · " : "") + rows.length + " of " + chosen.length +
                " processed · " + rows.filter(row => !row.ok).length + " need attention");
            if (mode !== "verify") refresh(true);
        } catch (e) { setSummary(String(e)); }
        finally { locked.current = false; setProgress(null); setAction(null); setConfirmation(""); }
    }

    useEffect(() => {
        let active = true;
        setError("");
        setItems(null);
        invoke<Item[]>("list_quarantine").then(rows => {
            if (active) setItems(rows);
        }).catch(reason => { if (active) setError(String(reason)); });
        return () => { active = false; };
    }, [revision]);

    useEffect(() => {
        setHistory(null);
        setLogError("");
        if (!expanded) return;
        let active = true;
        invoke<Removal[]>("removal_history").then(rows => {
            if (active) setHistory(rows);
        }).catch(reason => { if (active) setLogError(String(reason)); });
        return () => { active = false; };
    }, [expanded, revision]);

    return <Panel className="space-y-4 p-5 text-sm">
        <div className="flex justify-between">
            <h2 className="text-lg font-semibold">Quarantine</h2>
            <button className="text-accent" disabled={busy} onClick={() => refresh()}>Refresh</button>
        </div>
        <p className="text-muted">Expand a finding in History to move it here. Files remain potentially dangerous. Never open them directly.</p>
        <label className="block">Review quarantined files
            <select disabled={busy || !!action} className={field + " ml-2"} value={days} onChange={e => {
                localStorage.setItem(key, e.target.value);
                setDays(reviewInterval(e.target.value));
            }}>
                {intervals.map(n => <option key={n} value={n}>{n ? "After " + n + " days" : "No reminder"}</option>)}
            </select>
        </label>
        <p className="text-xs text-muted">Older items are flagged here for review. Files stay until you restore or remove them.</p>
        {error ? <p role="alert" className="text-red-400">{error}</p> : !items ? <p>Loading…</p> : !items.length && <p>No files in quarantine.</p>}
        {!!items?.length && <div className="space-y-3 rounded-lg border border-border p-4">
            <div className="flex flex-wrap items-center gap-3">
                <strong>{chosen.length} selected · {due.length} due for review</strong>
                {!busy && !action && <>
                    <button className="text-accent" onClick={() => setSelected(items.map(i => i.id))}>Select all ({items.length})</button>
                    {!!due.length && <button className="text-accent" onClick={() => setSelected(due.map(i => i.id))}>Select due</button>}
                    {!!chosen.length && <button onClick={() => setSelected([])}>Clear</button>}
                </>}
            </div>
            {busy ? <div role="status">Processed {progress} of {chosen.length}
                <button className="ml-4 text-accent" onClick={() => { stopped.current = true; }}>Stop after current operation</button>
            </div> : action ? <div className="space-y-3">
                <p className="text-amber-400">{action === "restore"
                    ? "Restore only trusted files. A matching hash does not mean a file is safe. Existing files will not be replaced."
                    : "Permanent deletion cannot be undone. Removal history retains the original paths and hashes."}</p>
                <ul className="max-h-40 overflow-auto break-all">{chosen.map(item =>
                    <li key={item.id}><bdi>{item.finding.path}</bdi></li>)}</ul>
                <label>Type {confirmText(action, chosen.length)} to confirm
                    <input className={field + " ml-2 w-40"} autoComplete="off" value={confirmation} onChange={e => setConfirmation(e.target.value)} />
                </label>
                <div className="flex gap-4">
                    <button className={field + " disabled:opacity-40"} disabled={confirmation !== confirmText(action, chosen.length)}
                        onClick={() => void execute(action)}>{action === "restore" ? "Restore selected" : "Delete permanently"}</button>
                    <button onClick={() => { setAction(null); setConfirmation(""); }}>Cancel</button>
                </div>
            </div> : !!chosen.length && <div className="flex flex-wrap gap-3">
                <button className={field} onClick={() => void execute("verify")}>Verify selected</button>
                <button className={field} onClick={() => setAction("restore")}>Restore selected</button>
                <button className={field + " text-red-400"} onClick={() => setAction("delete")}>Delete selected</button>
            </div>}
        </div>}
        {summary && <div role="status" className="space-y-2">
            <strong>{summary}</strong>
            <ul className="max-h-56 space-y-2 overflow-auto break-all">{results.map((row, index) =>
                <li key={index} className={row.ok ? "text-muted" : "text-amber-400"}><bdi>{row.path}</bdi> · {row.message}</li>)}</ul>
            <button className="text-accent" onClick={() => { setResults([]); setSummary(""); }}>Dismiss</button>
        </div>}
        {items && <PagedRows key={revision} rows={items} label="Quarantined files">{item => <article key={item.id} className="space-y-2 break-all rounded-lg border border-border bg-background p-4">
            <label className="inline-flex items-center gap-3">
                <input type="checkbox" disabled={busy || !!action} checked={selectedIds.has(item.id)}
                    aria-label={"Select " + item.finding.path}
                    onChange={e => setSelected(e.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))} />
                <strong>{item.finding.name}</strong>
            </label>
            {reviewDue(item.time, days) && <span className="ml-3 text-amber-400">Due for review</span>}
            <p className="text-muted">{new Date(item.time).toLocaleString()} · {formatBytes(item.finding.size)}</p>
            <p className="selectable"><bdi>{item.finding.path}</bdi></p>
            <p className="selectable font-mono text-xs text-muted">SHA-256 · {item.finding.hash}</p>
            {!selected.length && <Actions item={item} refresh={() => refresh()} />}
        </article>}</PagedRows>}
        <details className="border-t border-border pt-4" onToggle={e => expand(e.currentTarget.open)}>
            <summary className="cursor-pointer font-semibold">Removal history{history && " ("+history.length+")"}</summary>
            {logError && <p role="alert">{logError}</p>}
            {expanded && !history && !logError && <p role="status">Loading history…</p>}
            {expanded && history && <PagedRows rows={history} label="Removal history">{({ item, time, status }) => <div key={item.id + "-" + time} className="selectable mt-3 space-y-1 break-all">
                <strong>{status} · {new Date(time).toLocaleString()}</strong>
                <p>{item.finding.name} · <bdi>{item.finding.path}</bdi></p>
                <p className="font-mono text-xs text-muted">{item.finding.hash}</p>
            </div>}</PagedRows>}
        </details>
    </Panel>;
}
