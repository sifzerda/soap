// src/components/layout/StatusBar.tsx

import { version } from "../../../src-tauri/tauri.conf.json";
import { Database, Circle, LoaderCircle, Pause, Gauge, Clock } from "lucide-react";
import useScanStore from "../../store/useScanStore";
import { formatTime } from "../../utils/formatTime";

export default function StatusBar() {
    const status = useScanStore((state) => state.status);
    // The footer needs only one sample per active second and the final totals.
    const seconds = useScanStore((state) => Math.floor(state.progress.elapsedMs / 1000));

    const { files, filesPerSecond: speed } = useScanStore.getState().progress;
    const scanning = status === "scanning";
    const paused = status === "paused";

    return (
        <footer className="shield-footer flex min-h-10 shrink-0 items-center justify-between border-t border-border bg-sidebar px-6 text-xs text-muted">
            <div className="flex items-center gap-5">
                <span className="flex items-center gap-2">
                    {scanning ? (
                        <LoaderCircle size={14} className="animate-spin text-accent" />
                    ) : paused ? (
                        <Pause size={14} className="text-amber-400" />
                    ) : (
                        <Circle size={8} className="fill-current text-zinc-500" />
                    )}

                    <span role="status" aria-atomic="true" className="capitalize"><span className="sr-only">Scan status </span>{status}</span>
                </span>

                {status !== "idle" && (
                    <>
                        <span className="tabular-nums">
                            {files.toLocaleString()} files
                        </span>

                        <span className="flex items-center gap-2 tabular-nums">
                            <Gauge size={13} />
                            {speed.toLocaleString()} files/s avg
                        </span>

                        <span className="flex items-center gap-2 tabular-nums">
                            <Clock size={13} />
                            {formatTime(seconds * 1000)}
                        </span>
                    </>
                )}

                <span className="flex items-center gap-2">
                    <Database size={13} />
                    Local scanner
                </span>
            </div>

            <span>Soap Shield v{version}</span>
        </footer>
    );
}