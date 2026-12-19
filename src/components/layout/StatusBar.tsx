// src/components/layout/StatusBar.tsx

import { Database, Circle, LoaderCircle } from "lucide-react";
import useScanStore from "../../store/useScanStore";

export default function StatusBar() {
    const status = useScanStore((state) => state.status);
    const files = useScanStore((state) => state.progress.files);

    const scanning = status === "scanning";

    return (
        <footer className="flex h-10 shrink-0 items-center justify-between border-t border-border bg-sidebar px-6 text-xs text-muted">
            <div className="flex items-center gap-5">
                <span className="flex items-center gap-2">
                    {scanning ? (
                        <LoaderCircle size={14} className="animate-spin text-accent" />
                    ) : (
                        <Circle size={8} className="fill-current text-zinc-500" />
                    )}

                    <span className="capitalize">{status}</span>
                </span>

                {status !== "idle" && (
                    <span className="tabular-nums">
                        {files.toLocaleString()} files
                    </span>
                )}

                <span className="flex items-center gap-2">
                    <Database size={13} />
                    Definitions unavailable
                </span>
            </div>

            <span>Soap v0.1.0</span>
        </footer>
    );
}