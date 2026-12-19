import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../components/ui/Panel";
import { MoveAction } from "../components/MoveAction";
import { formatBytes } from "../utils/formatBytes";

interface Item {
    id: string;
    time: number;
    finding: { path: string; hash: string; size: number; name: string };
}

export default function Quarantine() {
    const [items, setItems] = useState<Item[] | null>(null);
    const [error, setError] = useState("");
    const [revision, refresh] = useState(0);
    useEffect(() => {
        let active = true;
        setError("");
        setItems(null);
        invoke<Item[]>("list_quarantine").then(rows => {
            if (active) setItems(rows);
        }).catch(reason => { if (active) setError(String(reason)); });
        return () => { active = false; };
    }, [revision]);

    return <Panel className="space-y-4 p-5 text-sm">
        <div className="flex justify-between">
            <h2 className="text-lg font-semibold">Quarantine</h2>
            <button className="text-accent" onClick={() => refresh(n => n + 1)}>Refresh</button>
        </div>
        <p className="text-muted">Expand a finding in History to move it here. Soap supports local Downloads, Desktop and Documents folders on the same drive. Files are renamed and moved, and remain potentially dangerous. Never open them directly.</p>
        {error ? <p role="alert" className="text-red-400">{error}</p> : !items ? <p>Loading…</p> : !items.length && <p>No files in quarantine.</p>}
        {items?.map(({ id, time, finding }) => <article key={id} className="space-y-2 break-all rounded-lg border border-border bg-background p-4">
            <strong>{finding.name}</strong>
            <p className="text-muted">{new Date(time).toLocaleString()} · {formatBytes(finding.size)}</p>
            <p className="selectable"><bdi>{finding.path}</bdi></p>
            <p className="selectable font-mono text-xs text-muted">SHA-256 · {finding.hash}</p>
            <MoveAction request={{ id }} path={finding.path} refresh={() => refresh(n => n + 1)} />
        </article>)}
    </Panel>;
}
