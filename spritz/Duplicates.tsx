import type { ToolProps } from "../src/utils/spritzNavigation";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Panel from "../src/components/ui/Panel";
import { useCleanupExclusions } from "../src/store/useExclusions";
import { formatBytes } from "../src/utils/formatBytes";

type Group = { bytes: number; paths: string[] };
type Report = { folder: string; groups: Group[]; skipped: number; partial: boolean };

export default function Duplicates({busy,onBusy}: ToolProps) {
    const exclusions = useCleanupExclusions(s => s.rules);
    const [report, show] = useState<Report | null>(null);
    const [error, fail] = useState("");
    const [filter, search] = useState("");
    const [minimum, setMinimum] = useState(1024 * 1024);
    async function inspect() {
        if (busy) return;
        onBusy(true);
        fail("");
        try {
            const data = await invoke<Report | null>("find_duplicates", { exclusions, minimum });
            if (data) { show(data); search(""); }
        } catch (e) { fail(String(e)); }
        finally { onBusy(false); }
    }
    const term = filter.trim().toLowerCase();
    const groups = report?.groups.filter(g => g.paths.some(p => p.toLowerCase().includes(term))) ?? [];
    const extra = groups.reduce((sum,g) => sum + g.bytes * (g.paths.length - 1), 0);
    return <div className="mx-auto max-w-5xl space-y-4">
        <Panel>
            <h2 className="text-xl font-semibold">Duplicate finder</h2>
            <p className="my-3 text-sm text-muted">Compare file contents in one local folder. Spritz ignores empty files and applies your exclusions. This review leaves every copy in place.</p>
            <div className="flex flex-wrap items-center gap-3 text-sm">
                <label>Minimum size
                    <select className="ml-2 rounded-lg border border-border bg-background p-2" disabled={busy} value={minimum}
                        onChange={e=>{setMinimum(Number(e.target.value));show(null);}}>
                        {[1,1048576,10485760,104857600].map(n=><option key={n} value={n}>{formatBytes(n)}</option>)}
                    </select>
                </label>
                <button className="rounded-lg border border-border px-4 py-2 text-accent" disabled={busy} onClick={inspect}>
                    {busy ? "Comparing files…" : "Choose folder"}
                </button>
            </div>
            {error && <p role="alert" className="mt-3">{error}</p>}
        </Panel>
        {report && <Panel>
            <p className="break-all text-sm text-muted">{report.folder}</p>
            <h3 className="my-3 text-lg font-semibold">{groups.length} groups shown · {formatBytes(extra)} in extra copies</h3>
            <p className="text-sm text-muted">Logical size after keeping one file per group. Identical files may be required by different apps. Skipped entries or comparisons · {report.skipped}</p>
            {report.partial && <p role="status" className="mt-3 font-semibold">Partial results. A scan limit was reached. Choose a smaller folder or increase the minimum size.</p>}
            {report.groups.length > 0 && <input type="search" value={filter} aria-label="Filter groups by path" placeholder="Filter groups by path" onChange={e=>search(e.target.value)} className="mt-4 w-full rounded-lg border border-border bg-background p-2"/>}
            {!groups.length && <p className="mt-4">{term ? "No matching groups." : "No duplicates found among the files compared."}</p>}
        </Panel>}
        {groups.map((g,i)=><Panel key={i}>
            <h3 className="mb-2 font-semibold">{g.paths.length} copies · {formatBytes(g.bytes)} each</h3>
            {g.paths.map((path,j)=><p key={j} className="select-text break-all border-t border-border py-2 text-sm">{path}</p>)}
        </Panel>)}
    </div>;
}
