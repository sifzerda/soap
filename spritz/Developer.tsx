import { action } from "../src/components/ui/controlStyles";
import type { ToolProps } from "../src/utils/spritzNavigation";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderSearch, PackageSearch } from "lucide-react";
import { useCleanupExclusions as useExclusions } from "../src/store/useExclusions";
import Cleanup from "../src/pages/Cleanup";
import Panel from "../src/components/ui/Panel";
import { formatBytes } from "../src/utils/formatBytes";

interface Usage {
    tool: string;
    folder: string;
    files: number;
    bytes: number;
    skipped: number;
    partial: boolean;
}
const help: Record<string,string> = {
    npm: "npm cache verify",
    "Yarn Classic": "yarn cache dir",
    pnpm: "pnpm store path",
    pip: "py -m pip cache info",
};
const button = "flex items-center gap-2 " + action;

export default function Developer({busy, onBusy}: ToolProps) {
    const rules = useExclusions(s => s.rules);
    const [report, setReport] = useState<{project:boolean; rows:Usage[]} | null>(null);
    const [error, fail] = useState("");
    const [working, setWorking] = useState(false);
    const [logs, setLogs] = useState(false);
    async function inspect(project: boolean) {
        if (busy) return;
        onBusy(true); setWorking(true); fail("");
        try {
            const rows = await invoke<Usage[] | null>("developer_usage", {project, exclusions:rules});
            if (rows) setReport({project,rows: rows.sort((a,b) => b.bytes-a.bytes)});
        } catch (e) { fail(String(e)); }
        finally { setWorking(false); onBusy(false); }
    }
    const rows = report?.rows ?? [];
    return <div className="space-y-4 text-sm">
        <div className="flex gap-3">
            <button className={button} disabled={busy} aria-pressed={!logs} onClick={() => setLogs(false)}>Storage analysis</button>
            <button className={button} disabled={busy} aria-pressed={logs} onClick={() => setLogs(true)}>Clean old logs</button>
        </div>
        {logs ? <Cleanup developer busy={busy} onBusy={onBusy}/> : <>
            <Panel>
                <h2 className="text-lg font-semibold">Developer storage</h2>
                <p className="my-3 text-muted">Measure common package caches and build folders. This view reads file sizes only. It cannot delete projects or packages.</p>
                <div className="flex flex-wrap gap-3">
                    <button className={button} disabled={busy} onClick={() => inspect(false)}><PackageSearch size={17}/>Check caches</button>
                    <button className={button} disabled={busy} onClick={() => inspect(true)}><FolderSearch size={17}/>Choose project</button>
                </div>
                <p className="mt-3 text-muted">Checks standard npm, Yarn, pnpm, pip, Cargo, Visual Studio, Unreal Engine and Unity locations. Custom paths and newer cache layouts may be missed.</p>
                {error && <p role="alert" className="mt-3 text-amber-400">{error}</p>}
                {working && <p role="status" className="mt-3 text-accent">Checking folder sizes…</p>}
            </Panel>
            {report && !working && !error && <Panel>
                <h2 className="text-lg font-semibold">{report.project ? "Project folders" : "Tool caches"} · {formatBytes(rows.reduce((n,r)=>n+r.bytes,0))}</h2>
                <p className="my-2 text-muted">Logical sizes can count shared files more than once. These are not estimates of space you can recover.</p>
                {rows.some(r=>r.partial || r.skipped) && <p className="my-3 text-amber-400">Incomplete totals. Some entries were excluded, inaccessible or beyond the analysis limits.</p>}
                {!rows.length && <p>No recognised accessible folders found.</p>}
                {rows.map(row => <div className="space-y-1 border-t border-border py-3" key={row.folder}>
                    <div className="flex justify-between font-semibold"><span>{row.tool}</span><span>{formatBytes(row.bytes)}{row.partial && " · partial"}</span></div>
                    <p className="selectable break-all text-muted"><bdi>{row.folder}</bdi></p>
                    <p>{row.files.toLocaleString()} files · {row.skipped.toLocaleString()} skipped</p>
                    {!report.project && help[row.tool] && <p className="text-muted">Optional terminal check <code className="selectable text-accent">{help[row.tool]}</code></p>}
                </div>)}
            </Panel>}
        </>}
    </div>;
}
