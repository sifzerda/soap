import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Entry } from "../../hooks/useHistoryPage";
import type { ScanProgress } from "../../types/scanner";
import DetectionResults from "../scanner/DetectionResults";
import EngineStatistics from "../scanner/EngineStatistics";
import ScanErrors from "../scanner/ScanErrors";
import { formatTime } from "../../utils/formatTime";
import { formatBytes } from "../../utils/formatBytes";

export default function Report({ entry }: { entry: Entry }) {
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
            {report.excludedFiles != null && <p className="mt-2">Excluded by rule · {report.excludedFiles} files · {report.excludedFolders ?? 0} folders</p>}
            <p className="mt-2">{report.directories} folders · {report.detection.hashed} hashed · {formatBytes(report.detection.bytesHashed)} read · {report.skipped} skipped · {report.detection.oversized} oversized</p>
            {entry.cancelled && <p className="mt-3 text-amber-400">Partial results from a cancelled scan.</p>}
            <EngineStatistics detection={report.detection} />
            <DetectionResults detection={report.detection} scanId={entry.id} />
            <ScanErrors total={report.errors} errors={report.errorDetails} />
        </div>
    );
}

