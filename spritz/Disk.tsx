import type { ToolProps } from "../src/utils/spritzNavigation";
import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderSearch } from "lucide-react";
import Panel from "../src/components/ui/Panel";
import { useCleanupExclusions } from "../src/store/useExclusions";
import { formatBytes } from "../src/utils/formatBytes";

import { share, visibleRows, type DiskReport as Report } from "./diskView";

const field="rounded-lg border border-border bg-background px-3 py-2 aria-pressed:text-accent aria-pressed:border-accent";

export default function Disk({busy, onBusy}: ToolProps) {
    const exclusions = useCleanupExclusions(s => s.rules);
    const [report, setReport] = useState<Report | null>(null);
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");
    const [folders,setFolders]=useState(true);
    const [category,setCategory]=useState("");
    const [order,setOrder]=useState("size");
    function select(showFolders:boolean,name="") {
        setFolders(showFolders);
        setCategory(name);
        setOrder("size");
        setQuery("");
    }
    async function inspect() {
        if (busy) return;
        onBusy(true);
        setError("");
        try {
            const result = await invoke<Report | null>("disk_usage", { exclusions });
            if (result) { setReport(result); select(result.folder_count>0); }
        } catch (e) { setError(String(e)); }
        finally { onBusy(false); }
    }
    const info = report?.summary;
    const rows = useMemo(() => report ? visibleRows(report, folders, category, query, order) : [],
        [report, folders, category, query, order]);
    const groups = useMemo(() => report ? Object.entries(report.groups).sort((a,b)=>b[1][0]-a[1][0]) : [], [report]);
    return <div className="mx-auto max-w-5xl space-y-4">
        <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">Disk analyser</h2>
                <button disabled={busy} onClick={inspect} className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:text-accent">
                    <FolderSearch size={17}/>{busy ? "Analysing…" : "Choose folder"}
                </button>
            </div>
            <p className="mt-3 text-sm text-muted">Choose a local folder below the drive root. Spritz checks up to 50,000 entries and respects cleanup exclusions. Files stay in place.</p>
            {error && <p role="alert" className="mt-3">{error}</p>}
        </Panel>
        {report && info && <>
            <Panel>
                <p className="break-all text-sm text-muted">{info.folder}</p>
                <h3 className="my-2 text-2xl font-semibold">{formatBytes(info.bytes)} across {info.files.toLocaleString()} files</h3>
                <p className="mb-4 text-sm text-muted">Logical file sizes · {info.skipped.toLocaleString()} skipped entries</p>
                {info.partial && <p role="status" className="mb-4 font-semibold">Partial results. A scan limit was reached. Choose a smaller subfolder for more detail.</p>}
                <h3 className="mb-3 font-semibold">Storage by file type</h3>
                {groups.map(([name,[size,count]]) =>
                    <button key={name} aria-pressed={!folders && category===name}
                        className="mb-1 w-full rounded-lg p-2 text-left hover:bg-hover aria-pressed:bg-background aria-pressed:text-accent"
                        onClick={()=>select(false,category===name ? "" : name)}>
                        <span className="flex justify-between gap-3 text-sm"><span>{name} · {count.toLocaleString()}</span>
                            <span>{formatBytes(size)} · {share(size,info.bytes)}</span></span>
                        <progress className="h-2 w-full accent-accent" aria-label={name} max={info.bytes || 1} value={size}/>
                    </button>)}
                <p className="mt-2 text-xs text-muted">Select a file type to see its largest files. Percentages use the whole analysed folder.</p>
            </Panel>
            <Panel>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <button className={field} aria-pressed={folders} onClick={()=>select(true)}>Largest folders</button>
                    <button className={field} aria-pressed={!folders && !category} onClick={()=>select(false)}>Largest files</button>
                    <input type="search" aria-label="Search ranked results" placeholder="Search ranked results" value={query}
                        onChange={e=>setQuery(e.target.value)} className={field+" min-w-0 flex-1"}/>
                    <select aria-label="Sort results" value={order} onChange={e=>setOrder(e.target.value)} className={field}>
                        <option value="size">Largest first</option><option value="name">Name</option>
                        {folders && <option value="count">Most files</option>}
                    </select>
                </div>
                <h3 className="mt-4 font-semibold">{folders ? "First-level folders" : category || "All file types"} · {rows.length} results</h3>
                <p className="my-2 text-sm text-muted">{folders
                    ? "Top "+report.folders.length+" of "+report.folder_count+" folders with counted files, including subfolders. Files directly in the selected folder · "+report.direct[1]+" ("+formatBytes(report.direct[0])+")."
                    : "Search covers the 25 largest files in this selection. Choose a smaller folder for more detail."}</p>
                {!rows.length && <p role="status">{query.trim() ? "No matches in this list." : "No entries in this list."}</p>}
                {rows.map(([size,path,count],i) => <div key={i} className="border-t border-border py-3 text-sm">
                    <div className="flex justify-between gap-4">
                        <bdi className="min-w-0 select-text break-all">{path}</bdi>
                        <span className="shrink-0 font-medium">{formatBytes(size)} · {share(size,info.bytes)}</span>
                    </div>
                    {count!==undefined && <p className="text-xs text-muted">{count.toLocaleString()} files</p>}
                    <progress aria-label={path} className="h-1 w-full accent-accent" max={info.bytes||1} value={size}/>
                </div>)}
            </Panel>
        </>}
    </div>;
}
