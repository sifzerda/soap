import PageControls from "../components/ui/PageControls";
// src/pages/Detection.tsx

import { isScanActive } from "../utils/scanState";
import { useState } from "react";
import useScanStore from "../store/useScanStore";
import useAppStore from "../store/useAppStore";
import DetectionResults from "../components/scanner/DetectionResults";
import EngineStatistics from "../components/scanner/EngineStatistics";
import Report from "../components/history/Report";
import { useHistoryPage } from "../hooks/useHistoryPage";

const button = "rounded-lg border border-border bg-panel px-3 py-2 text-sm hover:bg-hover";

function CurrentScan() {
    const status = useScanStore((s) => s.status);
    const summary = useScanStore((s) => s.status === "completed" || s.status === "cancelled" ? s.progress : null);
    const open = useAppStore((s) => s.setActivePage);

    if (!summary) {
        const busy = isScanActive(status);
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
            <p className="pt-4 text-sm text-muted">{summary.detection.hashed} hashed · {summary.skipped} skipped · {summary.excludedFiles ?? 0} files and {summary.excludedFolders ?? 0} folders excluded · {summary.detection.oversized} oversized · {summary.errors} errors</p>
            <EngineStatistics detection={summary.detection} />
            <DetectionResults detection={summary.detection} />
        </div>
    );
}

export default function Detections() {
    const status = useScanStore((s) => s.status);
    const { page, pages, setPage, data, completed, error, refresh } = useHistoryPage();
    const [selected, setSelected] = useState<number | null>(null);

    const entries = data?.entries ?? [];
    const current = selected === 0 || (selected === null && completed && page === 0);
    const entry = current ? undefined : entries.find(item => item.id === selected)
        ?? entries.find(item => item.malwareCount + item.testCount > 0) ?? entries[0];

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Select scan" className="min-w-0 flex-1 rounded-lg border border-border bg-panel p-3 text-sm"
                    value={entry?.id ?? 0} onChange={(event) => setSelected(Number(event.target.value))}>
                    <option value={0}>Current session · {status}</option>
                    {entries.map((row) => (
                        <option key={row.id} value={row.id}>
                            #{row.id} · {row.kind} · {new Date(row.started).toLocaleString()} · {row.malwareCount + row.testCount} matches {row.cancelled ? "· partial" : ""}
                        </option>
                    ))}
                </select>
                <button className={button} onClick={refresh}>Refresh</button>
            </div>
            {pages > 1 && (
                <div className="flex items-center justify-between">
                    <PageControls page={page} pages={pages} buttonClass={button}
                        previous="Newer scans" next="Older scans"
                        onPage={value => { setSelected(null); setPage(value); }}>
                        <span className="text-xs text-muted">Page {page + 1} of {pages}</span>
                    </PageControls>
                </div>
            )}
            {error && <p role="alert" className="text-amber-400">History unavailable. {error}</p>}
            <article className="rounded-xl border border-border bg-panel">
                {entry ? <Report key={entry.id} entry={entry} /> : <CurrentScan />}
            </article>
        </div>
    );
}
