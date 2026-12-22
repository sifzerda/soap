import { action as button } from "../ui/controlStyles";
import { downloadBlob } from "../../utils/download";
import { useLayoutEffect, useMemo, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Download } from "lucide-react";
import type { Entry } from "../../hooks/useHistoryPage";
import type { ScanProgress } from "../../types/scanner";
import { coverage, groups, csvBlob, toJson } from "../../utils/reports";
import { formatTime } from "../../utils/formatTime";
import { formatBytes } from "../../utils/formatBytes";
import Compare from "./Compare";

type Props = { entry: Entry; report: ScanProgress };

function Charts({ report }: Pick<Props,"report">) {
    const [tab,setTab] = useState("Engine coverage");
    const breakdown = useMemo(()=>groups(report),[report]);
    const n = report.detection.detections.length;
    const rows = tab === "Engine coverage" ? coverage(report) :
        breakdown.map(([label,checked])=>({label, checked, total:n, cached:0, enabled:true}));
    return <section className="mt-4 space-y-3 rounded-xl border border-border p-4">
        <div className="flex gap-4">{["Engine coverage","Detection breakdown"].map(t=>
            <button key={t} aria-pressed={tab===t} className={tab===t ? "font-semibold text-accent" : "text-muted"} onClick={()=>setTab(t)}>{t}</button>)}</div>
        {rows.map(({label, checked, cached, total, enabled}) => {
            const live = total ? Math.min(100,checked*100/total) : 0;
            const reused = total ? Math.min(100-live,cached*100/total) : 0;
            return <div key={label} className="grid grid-cols-[minmax(7rem,1fr)_2fr_1fr] items-center gap-3 text-xs">
                <span>{label}</span>
                <svg aria-hidden="true" className="h-2 w-full rounded" viewBox="0 0 100 6" preserveAspectRatio="none">
                    <rect width="100" height="6" fill="#303b4a"/>
                    {enabled && <><rect width={live} height="6" fill="#22d3ee"/>
                        <rect x={live} width={reused} height="6" fill="#a78bfa"/></>}
                </svg>
                <span className="text-right tabular-nums">{enabled == null ? "Not recorded" : !enabled ? "Disabled" :
                    checked.toLocaleString() + (cached ? " + " + cached.toLocaleString() : "") + " / " + total.toLocaleString()}</span>
            </div>;
        })}
        <p className="text-xs leading-5 text-muted">{tab==="Engine coverage" ?
            "Cyan · live checks. Violet · reused results. SHA-256 uses included files as its total. Other engines use hashed files." :
            n ? "Grouped by classification across " + n + " stored findings, before filters." : "No stored findings to group."}</p>
    </section>;
}

function PrintReport({ entry, report }: Props) {
    const d = report.detection;
    return <article id="soap-print">
        <header><img src="/soap-dispenser.png" width={44} height={44} alt=""/><h1>Soap · Scan report #{entry.id}</h1></header>
        <p>{entry.kind} · {new Date(entry.started).toLocaleString()} · {entry.cancelled ? "Cancelled – partial results" : "Completed"}</p>
        <p className="whitespace-pre-wrap">{entry.roots}</p>
        <h2>Scan summary</h2>
        <p>{report.files} included files · {report.directories} folders · {formatBytes(d.bytesHashed)} hashed · {formatTime(report.elapsedMs)} active · {report.filesPerSecond} files/s</p>
        <p>{report.skipped} skipped · {d.oversized} oversized · {report.errors} errors</p>
        {report.excludedFiles != null && <p>Excluded by rule · {report.excludedFiles} files and {report.excludedFolders ?? 0} folders</p>}
        {report.resources && <p>Last sample · {report.resources.mode} · CPU {report.resources.cpu ?? "—"} · RAM {report.resources.memory ?? "—"} · worker limit {report.resources.workerLimit}</p>}
        <h2>Engine coverage</h2>
        {coverage(report).map(c=><p key={c.label}>{c.label} · {c.enabled == null ? "Not recorded" : !c.enabled ? "Disabled" :
            c.checked + " live checks + " + c.cached + " reused / " + c.total}</p>)}
        {d.clamav?.enabled && <p>ClamAV · {d.clamav.available ? "Available" : "Unavailable"} · {d.clamav.limited} limited · {d.clamav.errors} errors</p>}
        {d.yara?.enabled && <p>YARA-X · {d.yara.demo ? "Demo" : "Local"} · {d.yara.errors} errors · {d.yara.fingerprint}</p>}
        <h2>Findings · {d.malwareCount} non-test matches · {d.testCount} tests</h2>
        <p>{d.detections.length} stored details. Review coverage and errors before interpreting results.</p>
        {d.detections.map((f,i)=><section key={i}><b>{f.name} · {f.source} · {f.category}</b><p>{f.path}</p><code>{f.hash}</code></section>)}
        {!!d.archives?.total && <><h2>Archive evidence · {d.archives.details.length} of {d.archives.total}</h2>
            {d.archives.details.map((a,i)=><section key={i}><b>{a.status} · {a.path}</b><p>{a.evidence}</p></section>)}</>}
        {!!report.errors && <><h2>Error details · {report.errorDetails.length} of {report.errors}</h2>
            {report.errorDetails.map((e,i)=><section key={i}>{e.path} · {e.message}</section>)}</>}
    </article>;
}

export default function ReportTools({entry,report}: Props) {
    const [compare,setCompare] = useState(false);
    const [printing,setPrinting] = useState(false);
    const [message,setMessage] = useState("");
    function download(type:"csv"|"json") {
        try {
            const blob = type==="csv" ? csvBlob(entry,report)
                : new Blob([toJson(entry,report)], {type:"application/json"});
            const filename = "soap-scan-" + entry.id + "." + type;
            downloadBlob(blob, filename);
            setMessage("Download requested · " + filename);
        } catch (e) { setMessage(String(e)); }
    }
    useLayoutEffect(() => {
        if (!printing) return;
        const finish = () => setPrinting(false);
        window.addEventListener("afterprint", finish);
        return () => window.removeEventListener("afterprint", finish);
    }, [printing]);

    function print() {
        flushSync(() => setPrinting(true));
        try {
            window.print();
        } catch (error) {
            setPrinting(false);
            setMessage(String(error));
        }
    }
    return <>
        <div className="mt-4 flex flex-wrap items-center gap-2">
            <button className={button + " mr-auto"} aria-expanded={compare} onClick={()=>setCompare(!compare)}>
                {compare ? "Close comparison" : "Compare scans"}
            </button>
            <Download size={15} aria-hidden="true"/>
            <button className={button} onClick={print}>Print / PDF</button>
            <button className={button} onClick={()=>download("json")}>JSON</button>
            <button className={button} onClick={()=>download("csv")}>CSV</button>
        </div>
        <p className="mt-2 text-xs text-muted">Exports include saved paths and all stored findings, regardless of filters. Choose Microsoft Print to PDF to save a PDF.</p>
        {message && <p className="mt-2 text-xs text-accent" role="status">{message}</p>}
        {compare && <Compare entry={entry} report={report}/>}
        <Charts report={report}/>
        {printing && createPortal(<PrintReport entry={entry} report={report}/>,document.body)}
    </>;
}
