// src/components/scanner/PerformanceSelector.tsx

import { Leaf, Gauge, Zap } from "lucide-react";
import useSettingsStore from "../../store/useSettingsStore";
import type { PerformanceMode } from "../../types/scanner";

const MODES = [
    {
        id: "low",
        label: "Low",
        description: "Reduced system impact",
        icon: Leaf,
    },
    {
        id: "balanced",
        label: "Balanced",
        description: "Everyday scanning",
        icon: Gauge,
    },
    {
        id: "high",
        label: "High",
        description: "Maximum scan speed",
        icon: Zap,
    },
] as const;

export default function PerformanceSelector() {
    const performance = useSettingsStore((state) => state.performance);
    const setPerformance = useSettingsStore((state) => state.setPerformance);

    return (
        <div>
            <h3 className="mb-3 text-sm font-medium">
                Scan performance
            </h3>

            <div className="grid grid-cols-3 gap-3">
                {MODES.map(({ id, label, description, icon: Icon }) => {
                    const selected = performance === id;

                    return (
                        <button
                            key={id}
                            onClick={() => setPerformance(id as PerformanceMode)}
                            aria-pressed={selected}
                            className={`flex items-center gap-3 rounded-lg border p-4 text-left ${
                                selected
                                    ? "border-accent/50 bg-accent/5"
                                    : "border-border bg-background hover:bg-hover"
                            }`}
                        >
                            <Icon
                                size={21}
                                className={selected ? "text-accent" : "text-muted"}
                            />

                            <div>
                                <p className="text-sm font-medium">
                                    {label}
                                </p>

                                <p className="mt-1 text-xs text-muted">
                                    {description}
                                </p>
                            </div>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}