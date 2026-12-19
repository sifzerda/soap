import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { RefreshCw, Search } from "lucide-react";
import useScanStore from "../store/useScanStore";
import type { ScanProgress } from "../types/scanner";
import DetectionResults from "../components/scanner/DetectionResults";
import EngineStatistics from "../components/scanner/EngineStatistics";
import ScanErrors from "../components/scanner/ScanErrors";
import { formatTime } from "../utils/formatTime";
import { formatBytes } from "../utils/formatBytes";

export interface Entry {
    id: number;
    kind: string;
    roots: string;
    started: number;
    finished: number;
    cancelled: boolean;
    files: number;
    malwareCount: number;
    testCount: number;
}

export interface HistoryPage {
    entries: Entry[];
    total: number;
}

export function Report({ entry }: { entry: Entry }) {
    const [report, setReport] = useState<ScanProgress | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        invoke<string>("get_scan_report", { id: entry.id }).then((value) => {
            if (!active) return;
            const data = JSON.parse(value) as ScanProgress;
            if (!Array.isArray(data.detection?.detections) || !Array.isArray(data.errorDetails)) {
                throw new Error("This report uses an unsupported format.");
            }
            setReport(data);
        }).catch((reason) => { if (active) setError(String(reason)); });
        return () => { active = false; };
    }, [entry.id]);

    if (error) return <p role="alert" className="p-5 text-red-400">{error}</p>;
    if (!report) return <p className="p-5">Loading report…</p>;

    return (
        <div className="border-t border-border p-5 text-sm">
            <p className="selectable whitespace-pre-wrap break-all text-muted">{entry.roots}</p>
            <p className="mt-4">Finished {new Date(entry.finished).toLocaleString()} · Active {formatTime(report.elapsedMs)}</p>
            <p className="mt-2">{report.directories} folders · {report.detection.hashed} hashed · {formatBytes(report.detection.bytesHashed)} read · {report.skipped} skipped · {report.detection.oversized} oversized</p>
            {entry.cancelled && <p className="mt-3 text-amber-400">Partial results from a cancelled scan.</p>}
            <EngineStatistics detection={report.detection} />
            <DetectionResults detection={report.detection} scanId={entry.id} />
            <ScanErrors total={report.errors} errors={report.errorDetails} />
        </div>
    );
}

export default function History() {
    const completedAt = useScanStore((state) => state.completedAt);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(0);
    const [refresh, setRefresh] = useState(0);
    const [data, setData] = useState<HistoryPage | null>(null);
    const [error, setError] = useState("");
    const [expanded, setExpanded] = useState<number | null>(null);

    useEffect(() => {
        let active = true;
        setError("");
        setData(null);
        setExpanded(null);
        const timer = window.setTimeout(() => {
            invoke<HistoryPage>("get_scan_history", { search, page }).then((result) => {
                if (active) setData(result);
            }).catch((reason) => { if (active) setError(String(reason)); });
        }, 200);
        return () => { active = false; window.clearTimeout(timer); };
    }, [search, page, refresh, completedAt]);

    const button = "rounded-lg border border-border bg-panel px-4 py-2 text-sm hover:bg-hover";

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-3">
                <Search size={18} className="text-muted" />
                <input type="search" aria-label="Search scan type or location" placeholder="Search scan type or folder…"
                    className="min-w-0 flex-1 rounded-lg border border-border bg-panel p-3"
                    value={search} onChange={(event) => { setPage(0); setSearch(event.target.value); }} />
                <button className={button} onClick={() => setRefresh((n) => n + 1)}>
                    <RefreshCw size={15} className="mr-2 inline" />Refresh
                </button>
            </div>
            {error && <p role="alert" className="text-red-400">{error}</p>}
            {!error && !data && <p>Loading history…</p>}
            {data && <p className="text-sm text-muted">{data.total ? data.total + " scans · newest first" : "No saved scans match this view."}</p>}
            {data?.entries.map((entry) => (
                <article key={entry.id} className="overflow-hidden rounded-xl border border-border bg-panel">
                    <button aria-expanded={expanded === entry.id} className="flex w-full items-center justify-between gap-4 p-5 text-left hover:bg-hover"
                        onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}>
                        <span className="min-w-0 flex-1">
                            <strong className="capitalize">{entry.kind} scan</strong> · {new Date(entry.started).toLocaleString()}
                            <span className="mt-1 block truncate text-xs text-muted">{entry.roots}</span>
                        </span>
                        <span className="text-right text-xs">
                            {entry.cancelled ? "Cancelled" : "Completed"} · {entry.files.toLocaleString()} files
                            <span className={entry.malwareCount ? "block text-red-400" : "block text-muted"}>
                                {entry.malwareCount} non-test matches · {entry.testCount} test files
                            </span>
                        </span>
                        <span className="text-sm text-accent">{expanded === entry.id ? "Close" : "Details"}</span>
                    </button>
                    {expanded === entry.id && <Report entry={entry} />}
                </article>
            ))}
            {data && data.total > 25 && (
                <div className="flex items-center justify-between">
                    <button className={button} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
                    <span>Page {page + 1} of {Math.ceil(data.total / 25)}</span>
                    <button className={button} disabled={(page + 1) * 25 >= data.total} onClick={() => setPage(page + 1)}>Next</button>
                </div>
            )}
        </div>
    );
}
