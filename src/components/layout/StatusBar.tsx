// src/components/layout/StatusBar.tsx

import { Database, Circle } from "lucide-react";

export default function StatusBar() {
    return (
        <footer className="flex h-10 shrink-0 items-center justify-between border-t border-border bg-sidebar px-6 text-xs text-muted">
            <div className="flex items-center gap-5">
                <span className="flex items-center gap-2">
                    <Circle size={8} className="fill-current text-zinc-500" />
                    Idle
                </span>

                <span className="flex items-center gap-2">
                    <Database size={13} />
                    Definitions unavailable
                </span>
            </div>

            <span>Soap v0.1.0</span>
        </footer>
    );
}