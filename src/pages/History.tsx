import PageControls from "../components/ui/PageControls";
// src/pages/History.tsx

import { useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import DatabaseTools from "../components/history/DatabaseTools";
import HistoryTrends from "../components/history/HistoryTrends";
import Report from "../components/history/Report";
import { useHistoryPage } from "../hooks/useHistoryPage";

export default function History() {
    const [search, setSearch] = useState("");
    const { page, pages, setPage, data, error, refresh } = useHistoryPage(search);
    const [expanded, setExpanded] = useState<number | null>(null);
    useEffect(() => { if (!data) setExpanded(null); }, [data]);

    const button = "rounded-lg border border-border bg-panel px-4 py-2 text-sm hover:bg-hover";

    return (
        <div className="space-y-4">
            <div className="flex items-center gap-3">
                <Search size={18} className="text-muted" />
                <input type="search" aria-label="Search scan type or location" placeholder="Search scan type or folder…"
                    className="min-w-0 flex-1 rounded-lg border border-border bg-panel p-3"
                    value={search} onChange={(event) => { setPage(0); setSearch(event.target.value); }} />
                <button className={button} onClick={refresh}>
                    <RefreshCw size={15} className="mr-2 inline" />Refresh
                </button>
            </div>
            <DatabaseTools />
            {error && <p role="alert" className="text-red-400">{error}</p>}
            {!error && !data && <p>Loading history…</p>}
            {data && <p className="text-sm text-muted">{data.total ? data.total + " scans · newest first" : "No saved scans match this view."}</p>}
            {data && <HistoryTrends rows={data.entries} open={id => {
                setExpanded(id);
                requestAnimationFrame(() => document.getElementById("scan-" + id)?.scrollIntoView({block:"start"}));
            }}/>}
            {data?.entries.map((entry) => (
                <article id={"scan-" + entry.id} key={entry.id} className="overflow-hidden rounded-xl border border-border bg-panel">
                    <button aria-expanded={expanded === entry.id} className="flex w-full items-center justify-between gap-4 p-5 text-left hover:bg-hover"
                        onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}>
                        <span className="min-w-0 flex-1">
                            <strong className="capitalize">{entry.kind} scan</strong> · {new Date(entry.started).toLocaleString()}
                            <span className="mt-1 block truncate text-xs text-muted">{entry.roots}</span>
                        </span>
                        <span className="text-right text-xs">
                            {entry.cancelled ? "Cancelled" : "Completed"} · {entry.files.toLocaleString()} files
                            <span className={entry.malwareCount ? "block text-red-400" : "block text-muted"}>
                                {entry.malwareCount} non-test matches · {entry.testCount} test files
                            </span>
                        </span>
                        <span className="text-sm text-accent">{expanded === entry.id ? "Close" : "Details"}</span>
                    </button>
                    {expanded === entry.id && <Report entry={entry} />}
                </article>
            ))}
            {pages > 1 && (
                <div className="flex items-center justify-between">
                    <button className={button} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
                    <span>Page {page + 1} of {pages}</span>
                    <PageControls page={page} pages={pages} buttonClass={button} onPage={setPage}>
                        <span>Page {page + 1} of {pages}</span>
                    </PageControls>
                </div>
            )}
        </div>
    );
}
