// src/components/scanner/ScanErrors.tsx

import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";

import type { ScanError } from "../../types/scanner";

interface ScanErrorsProps {
    errors: ScanError[];
    total: number;
}

export default function ScanErrors({ errors, total }: ScanErrorsProps) {
    const [expanded, setExpanded] = useState(false);

    if (!total) return null;

    return (
        <div className="mt-6 overflow-hidden rounded-lg border border-amber-400/20">
            <button
                onClick={() => setExpanded(!expanded)}
                aria-expanded={expanded}
                className="flex w-full items-center gap-3 bg-amber-400/5 px-4 py-4 text-left"
            >
                <AlertTriangle size={18} className="text-amber-400" />

                <div className="flex-1">
                    <p className="text-sm font-medium text-amber-400">
                        {total.toLocaleString()} filesystem errors
                    </p>

                    <p className="mt-1 text-xs text-muted">
                        Some locations could not be accessed.
                    </p>
                </div>

                {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {expanded && (
                <div className="max-h-64 overflow-y-auto bg-background">
                    {errors.map((error, index) => (
                        <div
                            key={`${error.path}-${index}`}
                            className="border-b border-border px-4 py-3 last:border-0"
                        >
                            <p className="selectable break-all font-mono text-xs text-zinc-300">
                                {error.path}
                            </p>

                            <p className="selectable mt-1 text-xs text-muted">
                                {error.message}
                            </p>
                        </div>
                    ))}

                    {total > errors.length && (
                        <p className="p-4 text-xs text-muted">
                            Showing the first {errors.length} of {total.toLocaleString()} errors.
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}