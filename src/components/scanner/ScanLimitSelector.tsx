// src/components/scanner/ScanLimitSelector.tsx

import { HardDrive } from "lucide-react";
import useSettingsStore from "../../store/useSettingsStore";

const FILE_LIMITS = [10, 25, 50, 100, 250, 500, 1024];

export default function ScanLimitSelector() {
    const maxFileSizeMb = useSettingsStore((state) => state.maxFileSizeMb);
    const setMaxFileSizeMb = useSettingsStore((state) => state.setMaxFileSizeMb);

    return (
        <div className="flex items-center justify-between gap-6">
            <div className="flex items-center gap-4">
                <HardDrive size={22} className="shrink-0 text-accent" />

                <div>
                    <h3 className="text-sm font-medium">
                        Maximum file size
                    </h3>

                    <p className="mt-1 text-xs leading-5 text-muted">
                        Larger files will be counted but excluded from hash detection.
                    </p>
                </div>
            </div>

            <select
                value={maxFileSizeMb}
                onChange={(event) => setMaxFileSizeMb(Number(event.target.value))}
                className="rounded-lg border border-border bg-background px-4 py-2.5 text-sm outline-none focus:border-accent"
            >
                {FILE_LIMITS.map((size) => (
                    <option key={size} value={size}>
                        {size === 1024 ? "1 GiB" : `${size} MiB`}
                    </option>
                ))}
            </select>
        </div>
    );
}