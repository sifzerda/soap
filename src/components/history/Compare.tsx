import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useHistoryPage, type Entry } from "../../hooks/useHistoryPage";
import { compareRows, readReport } from "../../utils/reports";
import type { ScanProgress } from "../../types/scanner";

const number = (n?: number) => n == null ? "—" : n.toLocaleString(undefined,{maximumFractionDigits:2});
const style = "rounded-lg border border-border bg-background px-3 py-2";

export default function Compare({ entry, report }: { entry: Entry; report: ScanProgress }) {
    const [search, setSearch] = useState("");
    const {data, page, pages, setPage, error} = useHistoryPage(search);
    const [other, setOther] = useState<Entry>();
    const [saved,setSaved] = useState<ReturnType<typeof compareRows>>();
    const [failure,setFailure] = useState("");
    useEffect(() => {
        if (!other) return;
        let live = true;
        invoke<string>("get_scan_report",{id:other.id}).then(raw => {
            if (live) setSaved(compareRows(report,readReport(raw)));
        }).catch(e => { if (live) setFailure(String(e)); });
        return () => { live = false; };
    },[other, report]);
    const choose = (row?: Entry) => { setOther(row); setSaved(undefined); setFailure(""); };
    return <div className="mt-3 space-y-3">
        <div className="flex flex-wrap gap-2">
            <input type="search" className={style} aria-label="Search comparison scans" placeholder="Scan type or folder"
                value={search} onChange={e => { choose(); setPage(0); setSearch(e.target.value); }}/>
            <select aria-label="Comparison scan" className={style + " min-w-0 flex-1"} value={other?.id ?? ""}
                onChange={e => choose(data?.entries.find(row=>row.id===Number(e.target.value)))}>
                <option value="">Choose a scan</option>
                {data?.entries.filter(r=>r.id!==entry.id).map(r => <option key={r.id} value={r.id}>#{r.id} · {r.kind} · {new Date(r.started).toLocaleString()} {r.cancelled && "· partial"}</option>)}
            </select>
            {pages > 1 && <>
                <button disabled={!page} onClick={()=>{ choose(); setPage(page-1); }}>Newer</button>
                <button disabled={page+1>=pages} onClick={()=>{ choose(); setPage(page+1); }}>Older</button>
            </>}
        </div>
        {(error || failure) && <p role="alert">{error || failure}</p>}
        {data && !data.entries.some(r=>r.id!==entry.id) && <p>No other scans on this page.</p>}
        {other && saved && <>
            <p className="selectable break-all text-xs text-muted">Comparison target · {other.roots}</p>
            {(entry.cancelled || other.cancelled || entry.kind!==other.kind || entry.roots!==other.roots) &&
                <p className="text-amber-400">These scans differ in scope or include partial results. Compare performance with care.</p>}
            <table className="w-full text-right text-xs tabular-nums">
                <thead><tr><th className="text-left">Metric</th><th>#{entry.id}</th><th>#{other.id}</th><th>Difference</th></tr></thead>
                <tbody>{saved.map(row => <tr className="border-t border-border" key={row.name}>
                    <th className="py-2 text-left font-normal">{row.name}</th><td>{number(row.current)}</td><td>{number(row.other)}</td>
                    <td>{row.delta != null && row.delta > 0 ? "+" : ""}{number(row.delta)}</td>
                </tr>)}</tbody>
            </table>
        </>}
    </div>;
}
