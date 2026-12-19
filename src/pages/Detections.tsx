import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import useScanStore from "../store/useScanStore";
import useAppStore from "../store/useAppStore";
import DetectionResults from "../components/scanner/DetectionResults";
import EngineStatistics from "../components/scanner/EngineStatistics";
import { Report, type HistoryPage } from "./History";

const button = "rounded-lg border border-border bg-panel px-3 py-2 text-sm hover:bg-hover";

function CurrentScan() {
    const status = useScanStore((s) => s.status);
    const summary = useScanStore((s) => s.progress);
    const open = useAppStore((s) => s.setActivePage);

    if (status !== "completed" && status !== "cancelled") {
        const busy = status === "scanning" || status === "paused";
        return (
            <div className="p-6 text-center">
                <p className="mb-4 text-sm text-muted">{busy ? "Detailed findings appear when the scan ends." : "No report is available for this session. Select a saved scan or start a new one."}</p>
                <button className={button} onClick={() => open("scan")}>{busy ? "View progress" : "Go to Scan"}</button>
            </div>
        );
    }

    return (
        <div className="px-5 pb-5">
            {status === "cancelled" && <p className="pt-4 text-amber-400">Cancelled scan · partial results</p>}
            <p className="pt-4 text-sm text-muted">{summary.detection.hashed} hashed · {summary.skipped} skipped · {summary.detection.oversized} oversized · {summary.errors} errors</p>
            <EngineStatistics detection={summary.detection} />
            <DetectionResults detection={summary.detection} />
        </div>
    );
}

export default function Detections() {
    const status = useScanStore((s) => s.status);
    const completed = useScanStore((s) => s.completedAt);
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState<number | null>(null);
    const [data, setData] = useState<HistoryPage | null>(null);
    const [error, setError] = useState("");
    const [refresh, setRefresh] = useState(0);

    useEffect(() => {
        let active = true;
        setError("");
        setData(null);
        invoke<HistoryPage>("get_scan_history", { page, search: "" }).then((result) => {
            if (!active) return;
            setData(result);
            setSelected((previous) => {
                if (previous === 0 || result.entries.some((entry) => entry.id === previous)) return previous;
                if (previous === null && completed && !page) return 0;
                return result.entries.find((entry) => entry.malwareCount + entry.testCount > 0)?.id ?? result.entries[0]?.id ?? 0;
            });
        }).catch((reason) => { if (active) setError(String(reason)); });
        return () => { active = false; };
    }, [page, completed, refresh]);

    const entry = data?.entries.find((item) => item.id === selected);
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Select scan" className="min-w-0 flex-1 rounded-lg border border-border bg-panel p-3 text-sm"
                    value={entry?.id ?? 0} onChange={(event) => setSelected(Number(event.target.value))}>
                    <option value={0}>Current session · {status}</option>
                    {data?.entries.map((row) => (
                        <option key={row.id} value={row.id}>
                            #{row.id} · {row.kind} · {new Date(row.started).toLocaleString()} · {row.malwareCount + row.testCount} matches {row.cancelled ? "· partial" : ""}
                        </option>
                    ))}
                </select>
                <button className={button} onClick={() => setRefresh(refresh + 1)}>Refresh</button>
            </div>
            {data && data.total > 25 && (
                <div className="flex items-center justify-between">
                    <button className={button} disabled={page === 0} onClick={() => { setSelected(null); setPage(page - 1); }}>Newer scans</button>
                    <span className="text-xs text-muted">Page {page + 1} of {Math.ceil(data.total / 25)}</span>
                    <button className={button} disabled={(page + 1) * 25 >= data.total} onClick={() => { setSelected(null); setPage(page + 1); }}>Older scans</button>
                </div>
            )}
            {error && <p role="alert" className="text-amber-400">History unavailable. {error}</p>}
            <article className="rounded-xl border border-border bg-panel">
                {entry ? <Report key={entry.id} entry={entry} /> : <CurrentScan />}
            </article>
        </div>
    );
}
