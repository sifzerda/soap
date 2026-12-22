import { useState } from "react";
import type { Entry } from "../../hooks/useHistoryPage";
import { pageStats } from "../../utils/reports";

const metrics = { files: "Files", malwareCount: "Non-test matches", testCount: "Test files" };
type Metric = keyof typeof metrics;

export default function HistoryTrends({ rows, open }: { rows: Entry[]; open: (id: number) => void }) {
    const [metric,setMetric] = useState<Metric>("files");
    const [hover,setHover] = useState<number | null>(null);
    if (!rows.length) return null;
    const totals = pageStats(rows);
    const high = Math.max(1,...rows.map(row => row[metric]));
    const focus = rows.find(row => row.id === hover) ?? rows[0];
    return <section className="space-y-4 rounded-xl border border-border bg-panel p-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">This page · {rows.length} scans</h2>
            <select aria-label="Trend metric" className="rounded-lg border border-border bg-background px-3 py-2"
                value={metric} onChange={e => setMetric(e.target.value as Metric)}>
                {Object.entries(metrics).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
            </select>
        </div>
        <dl className="grid grid-cols-4 gap-3">
            {([["Files included",totals.files],["Non-test matches",totals.matches],["Test files",totals.tests],["Cancelled",totals.partial]] as const)
                .map(([label,n]) => <div key={label}><dt className="text-xs text-muted">{label}</dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums">{n.toLocaleString()}</dd></div>)}
        </dl>
        <div className="flex h-24 items-end justify-center gap-1 border-b border-border" onMouseLeave={() => setHover(null)}>
            {[...rows].reverse().map(row => <button key={row.id} aria-label={"Open scan " + row.id + " · " + row[metric] + " " + metrics[metric]}
                className="h-full min-w-0 max-w-14 flex-1 rounded-t hover:bg-hover"
                onMouseEnter={() => setHover(row.id)} onFocus={() => setHover(row.id)} onClick={() => open(row.id)}>
                <svg viewBox="0 0 24 100" preserveAspectRatio="none" className="size-full" aria-hidden="true">
                    <rect x="2" width="20" y={100-Math.max(2,row[metric]/high*96)} height={Math.max(2,row[metric]/high*96)}
                        rx="1" fill={row.cancelled ? "#fbbf24" : "#22d3ee"} opacity={row.id===focus.id ? 1 : 0.6}/>
                </svg>
            </button>)}
        </div>
        <p className="text-xs text-muted">#{focus.id} · {new Date(focus.started).toLocaleString()} · {focus.kind} · {focus[metric].toLocaleString()} {metrics[metric].toLowerCase()} {focus.cancelled && "· partial"}</p>
        <p className="text-xs text-muted">Oldest to newest · Select a bar to open its report. Amber marks cancelled scans. Totals include partial results.</p>
    </section>;
}
