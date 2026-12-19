// src/components/scanner/ScanProgress.tsx

import { ScanLine, Square, CheckCircle2, CircleX, AlertTriangle, RotateCcw } from "lucide-react";

import Panel from "../ui/Panel";
import useScanStore from "../../store/useScanStore";
import { formatTime } from "../../utils/formatTime";

export default function ScanProgress() {
    const status = useScanStore((state) => state.status);
    const progress = useScanStore((state) => state.progress);
    const cancelling = useScanStore((state) => state.cancelling);
    const activeScan = useScanStore((state) => state.activeScan);
    const cancelScan = useScanStore((state) => state.cancelScan);
    const resetScan = useScanStore((state) => state.resetScan);

    const scanning = status === "scanning";
    const completed = status === "completed";
    const cancelled = status === "cancelled";

    const statistics = [
        { label: "Files enumerated", value: progress.files.toLocaleString() },
        { label: "Folders", value: progress.directories.toLocaleString() },
        { label: "Skipped", value: progress.skipped.toLocaleString() },
        { label: "Errors", value: progress.errors.toLocaleString() },
        { label: "Elapsed", value: formatTime(progress.elapsedMs) },
    ];

    return (
        <Panel>
            <div className="flex items-center gap-5">
                <div className="rounded-xl bg-accent/10 p-4">
                    {scanning && <ScanLine size={32} className="animate-pulse text-accent" />}
                    {completed && <CheckCircle2 size={32} className="text-emerald-400" />}
                    {cancelled && <CircleX size={32} className="text-amber-400" />}
                    {status === "failed" && <AlertTriangle size={32} className="text-red-400" />}
                </div>

                <div className="flex-1">
                    <h2 className="text-xl font-semibold capitalize">
                        {activeScan} Scan
                    </h2>

                    <p className="mt-1 text-sm text-muted">
                        {scanning && (cancelling ? "Stopping scan..." : "Enumerating files...")}
                        {completed && "File enumeration completed."}
                        {cancelled && "Scan cancelled."}
                        {status === "failed" && "Scan failed."}
                    </p>
                </div>

                {scanning ? (
                    <button
                        onClick={cancelScan}
                        disabled={cancelling}
                        className="flex items-center gap-2 rounded-lg border border-red-400/30 bg-red-400/10 px-5 py-3 text-sm text-red-400 hover:bg-red-400/20"
                    >
                        <Square size={16} />
                        {cancelling ? "Stopping" : "Cancel"}
                    </button>
                ) : (
                    <button
                        onClick={resetScan}
                        className="flex items-center gap-2 rounded-lg bg-hover px-5 py-3 text-sm hover:text-accent"
                    >
                        <RotateCcw size={16} />
                        New Scan
                    </button>
                )}
            </div>

            <div className="mt-7 h-1.5 overflow-hidden rounded-full bg-background">
                {scanning && (
                    <div className="scan-progress h-full w-1/3 rounded-full bg-accent" />
                )}

                {completed && (
                    <div className="h-full w-full bg-emerald-400" />
                )}
            </div>

            <div className="mt-7 grid grid-cols-5 gap-3">
                {statistics.map(({ label, value }) => (
                    <div key={label} className="rounded-lg bg-background p-4">
                        <p className="text-xs text-muted">{label}</p>

                        <p className="mt-2 text-lg font-semibold tabular-nums">
                            {value}
                        </p>
                    </div>
                ))}
            </div>

            {scanning && (
                <div className="mt-6 min-w-0">
                    <p className="mb-2 text-xs text-muted">
                        Current path
                    </p>

                    <p
                        title={progress.currentFile}
                        className="selectable truncate rounded-lg bg-background px-4 py-3 font-mono text-xs text-zinc-400"
                    >
                        {progress.currentFile || "Preparing scan..."}
                    </p>
                </div>
            )}

            <p className="mt-6 text-xs text-amber-400">
                File enumeration only. Malware detection is not yet enabled.
            </p>
        </Panel>
    );
}