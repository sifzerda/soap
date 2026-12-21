import { memo } from "react";
import type { ResourceStats as Stats } from "../../types/scanner";
import { resourceMetrics } from "../../utils/resources";

export default function ResourceStats({ stats, live = false }: { stats?: Stats; live?: boolean }) {
    return stats ? <Readings {...stats} live={live} /> : null;
}

// IPC creates a new stats object for each message. Compare the individual readings.
const Readings = memo(function Readings({ live, ...stats }: Stats & { live: boolean }) {
    const values = resourceMetrics(stats);
    if (!values.length) return null;
    return <section className="mt-5 space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{stats.mode} · {live ? "Current load" : "Last sample"}</h3>
            <span className="text-xs text-muted">{stats.reason}</span>
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {values.map(([label, value]) => <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 font-semibold tabular-nums">{value}</dd>
            </div>)}
        </dl>
        {stats.cpu == null && <p className="text-xs text-muted">CPU usage requires two valid readings.</p>}
    </section>;
});
