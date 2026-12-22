import { field } from "../components/ui/controlStyles";
import type { ToolProps } from "../utils/spritzNavigation";
import usePreferences from "../store/usePreferences";
import {ages,cleanupDefaults} from "../utils/preferences";
import { tracked } from "../utils/interruption";
import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Brush } from "lucide-react";
import Panel from "../components/ui/Panel";
import { useCleanupExclusions as useExclusions } from "../store/useExclusions";
import { formatBytes } from "../utils/formatBytes";
import { displayedSummary, confirmationText, selectedIndices, filterCandidates, type Preview } from "../utils/cleanup";

const categories = {
    npmlogs: ["npm debug logs", "Old debug logs in the standard npm log folder."],
    vslogs: ["Visual Studio logs", "Old .log files in the local ServiceHub logs folder. Keep logs needed for diagnostics."],
    temp: ["Temporary files", ".tmp and .temp files directly inside your user Temp folder."],
    dumps: ["Crash dumps", ".dmp and .mdmp files in your local CrashDumps folder. Keep files needed for troubleshooting."],
    reports: ["Error reports", ".wer files in the local Windows Error Reporting archive and its immediate subfolders."],
    thumbnails: ["Thumbnail caches", "Explorer thumbcache databases. Windows can recreate them. In-use files are skipped."],
};
type Category = keyof typeof categories;
type Outcome = { moved: number; bytes: number; skipped: string[]; delta: number | null };
type Entry = Omit<Outcome, "skipped"> & { skipped: number; label: string; time: number };
const key = "spritz-cleanup-history-v1";
function loadHistory(): Entry[] {
    try {
        const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
        return Array.isArray(rows) ? rows.filter(r => r && typeof r.label === "string" &&
            [r.time,r.moved,r.bytes,r.skipped].every(Number.isFinite) &&
            (r.delta === null || Number.isFinite(r.delta))).slice(0, 30) : [];
    } catch { return []; }
}
function deltaText(delta: number | null) {
    return delta === null ? "Unavailable" : (delta < 0 ? "−" : delta > 0 ? "+" : "") + formatBytes(Math.abs(delta));
}
export default function Cleanup({ busy, onBusy, cache, developer = false }: ToolProps & { developer?: boolean; cache?: {id:string; profile?:string; browser:string; kind:string; running:boolean|null} }) {
    const [category, setCategory] = useState<Category>(developer ? "npmlogs" : "temp");
    const [review, setReview] = useState(false);
    const [typed, type] = useState("");
    const [outcome, finish] = useState<Outcome | null>(null);
    const [history, setHistory] = useState(loadHistory);
    const [bin, setBin] = useState<[number,number] | null>(null);
    const [binError, setBinError] = useState("");
    async function checkBin() {
        setBinError("");
        setBin(null);
        try { setBin(await invoke<[number,number]>("bin_summary")); }
        catch (e) { setBinError(String(e)); }
    }
    const rules = useExclusions(s => s.rules);
    const [{days:initialDays,batch}] = useState(()=>cleanupDefaults(usePreferences.getState().values, developer, !!cache));
    const [days, setDays] = useState(initialDays);
    const [report, show] = useState<Preview | null>(null);
    const [error, fail] = useState("");
    const [query, search] = useState("");
    const [limit, expand] = useState(batch);
    const [selected, select] = useState(new Set<string>());
    const items = useMemo(() => report?.items ?? [], [report]);
    const total = useMemo(() => items.reduce((n, item) => n + item.bytes, 0), [items]);
    const visible = useMemo(() => filterCandidates(items, query), [items, query]);
    const displayed = useMemo(() => visible.slice(0, limit), [visible, limit]);
    const indices = useMemo(() => selectedIndices(items, selected), [items, selected]);
    const count = indices.length;
    const selectedBytes = useMemo(() => indices.reduce((n, i) => n + items[i].bytes, 0), [items, indices]);
    const reviewRows = useMemo(() => review && indices.map(i => {
        const item = items[i];
        return <li key={item.name} className="break-all"><bdi>{item.name}</bdi> · {formatBytes(item.bytes)}</li>;
    }), [review, indices, items]);
    function reset() {
        show(null); select(new Set()); setReview(false); type(""); fail(""); finish(null);
    }
    async function recycle() {
        if (!report || !review || !count || typed !== confirmationText(count) || busy) return;

        onBusy(true); fail(""); setBin(null);
        try {
            const result = await tracked("cleanup", () => invoke<Outcome>("recycle_selected", {
                token: report.token, indices, confirmation: typed, exclusions: rules,
            }));
            finish(result);
            const rows = [{ label: cache ? cache.browser + " · " + cache.kind : categories[category][0], time: Date.now(), moved: result.moved,
                bytes: result.bytes, skipped: result.skipped.length, delta: result.delta }, ...history].slice(0,30);
            setHistory(rows);
            try { localStorage.setItem(key, JSON.stringify(rows)); }
            catch { fail("Could not save the activity summary."); }
        } catch (e) { fail(String(e)); }
        finally {
            onBusy(false); show(null); setReview(false); type(""); select(new Set());
        }
    }
    async function preview() {
        if (busy || review) return;
        finish(null);
        onBusy(true);
        fail("");
        show(null);
        search("");
        select(new Set());
        expand(batch);
        try {
            show(await invoke<Preview>("preview_cleanup", { cacheId: cache?.id ?? null, category, days, exclusions: rules }));
        } catch (reason) { fail(String(reason)); }
        finally { onBusy(false); }
    }
    return <div className="space-y-4 text-sm">
        <Panel>
            <div className="flex items-center gap-3">
                <Brush className="text-accent" />
                <h2 className="text-lg font-semibold">{cache ? cache.kind : developer ? "Developer logs" : "System cleanup"}</h2>
            </div>
            {!cache && <div className="mt-4 flex flex-wrap gap-2">
                {(Object.keys(categories) as Category[]).filter(id => developer === (id === "npmlogs" || id === "vslogs")).map(id => <button key={id} disabled={busy || review}
                    className={field + " aria-pressed:text-accent aria-pressed:border-accent"}
                    aria-pressed={category === id} onClick={() => { reset(); setCategory(id); }}>{categories[id][0]}</button>)}
            </div>}
            <p className="my-4 text-muted">{cache ? "Only recognised cache entries are listed. Cached content may be downloaded again." : categories[category][1]} Spritz exclusions apply. Age alone cannot establish whether a file is safe to remove.</p>
            <div className="flex flex-wrap items-center gap-3">
                <label>Last modified at least <select className={field} disabled={busy || review} value={days}
                    onChange={e => {setDays(Number(e.target.value)); reset();}}>
                    {ages.map(n => <option key={n} value={n}>{n} days ago</option>)}
                </select></label>
                <button disabled={busy || review} onClick={preview} className="rounded-lg bg-accent px-4 py-2 font-semibold text-zinc-950">
                    {busy ? (review ? "Recycling…" : "Checking…") : "Preview files"}
                </button>
            </div>
            {error && <p role="alert" className="mt-3 text-amber-400">{error}</p>}
        </Panel>
        {outcome && <Panel>
            <h2 role="status" className="text-lg font-semibold">Recycled {outcome.moved} files · {formatBytes(outcome.bytes)}</h2>
            <p className="mt-2">Available space change on this drive · {deltaText(outcome.delta)}</p>
            <p className="text-muted">Other disk activity can affect this reading. Check the Windows Recycle Bin to restore files.</p>
            {!!outcome.skipped.length && <details className="mt-3"><summary>{outcome.skipped.length} skipped or unconfirmed</summary>
                {outcome.skipped.map(name => <p className="break-all" key={name}><bdi>{name}</bdi></p>)}</details>}
        </Panel>}
        {report && review && <Panel>
            <h2 className="text-lg font-semibold">Review {count} files · {formatBytes(selectedBytes)}</h2>
            {cache && <p className="my-2 break-all"><bdi>{[cache.browser,cache.profile,cache.kind].filter(Boolean).join(" · ")}</bdi></p>}
            <p className="selectable break-all text-muted"><bdi>{report.folder}</bdi></p>
            <p className="my-2">Includes selections hidden by filters. Windows may keep these files in the Recycle Bin until it is emptied. Recovery is not guaranteed.</p>
            <ul className="max-h-52 overflow-y-auto rounded-lg bg-background p-3">
                {reviewRows}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3">
                <label>Type <b>{confirmationText(count)}</b> <input className={field} value={typed} disabled={busy}
                    autoComplete="off" onChange={e => type(e.target.value)} /></label>
                <button className={field + " text-amber-400"} disabled={busy || typed !== confirmationText(count)}
                    onClick={recycle}>Move to Recycle Bin</button>
                <button className={field} disabled={busy} onClick={() => { setReview(false); type(""); }}>Cancel</button>
            </div>
        </Panel>}
        {report && !review && <Panel>
            <p className="selectable break-all text-muted">{report.folder}</p>
            <h2 role="status" className="my-2 text-xl font-semibold">{report.items.length} candidates · {formatBytes(total)}</h2>
            <p className="text-muted">{report.examined} entries checked · {report.skipped} skipped · {report.errors} unreadable</p>
            {report.limited && <p className="mt-2 text-amber-400">Partial preview. A file, folder or entry limit was reached. Totals cover listed files only.</p>}
            <p className="my-3">Sizes are logical file sizes. Recycling may not free space. Select only files you recognise.</p>
            {!!report.items.length && <>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                    <input type="search" aria-label="Search files" placeholder="Filter by filename" className={field}
                        value={query} onChange={e => {search(e.target.value); expand(batch);}} />
                    <span aria-live="polite">{count} selected across all results · {formatBytes(selectedBytes)}</span>
                    <button disabled={!count || (!!cache && cache.running !== false)} className={field + " text-accent"} onClick={() => setReview(true)}>Review selection</button>
                    <button className="text-accent" disabled={!count} onClick={() => select(new Set())}>Clear selection</button>
                </div>
                {cache && <SelectionSummary rows={displayed} selected={selected} count={count}/>}
                {cache && visible.length > 0 && <button className="mb-3 text-accent" disabled={cache.running !== false}
                    onClick={() => select(new Set([...selected, ...displayed.map(item => item.name)]))}>
                    Select displayed files ({displayed.length})</button>}
                {!visible.length && <p>No matching filenames.</p>}
                {displayed.map(item => <label key={item.name} className="flex items-center gap-3 border-t border-border py-3">
                    <input type="checkbox" disabled={!!cache && cache.running !== false} checked={selected.has(item.name)} onChange={e => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(item.name); else next.delete(item.name);
                        select(next);
                    }} />
                    <bdi className="flex-1 break-all">{item.name}</bdi>
                    <span className="text-muted">{item.ageDays} days old</span>
                    <span className="w-24 text-right tabular-nums">{formatBytes(item.bytes)}</span>
                </label>)}
                {visible.length > limit && <button className={field} onClick={() => expand(limit + batch)}>Show more</button>}
            </>}
        </Panel>}
        <Panel>
            <div className="flex items-center justify-between">
                <h2 className="font-semibold">Windows Recycle Bin · all drives</h2>
                <button className={field} disabled={busy} onClick={checkBin}>Check size</button>
            </div>
            {bin && <p>{bin[0]} items · {formatBytes(bin[1])}</p>}
            {binError && <p role="alert">{binError}</p>}
        </Panel>
        <Panel>
            <h2 className="mb-2 font-semibold">Recent cleanup · last 30 summaries</h2>
            {!history.length && <p className="text-muted">No cleanup activity yet.</p>}
            {history.map(entry => <p className="border-t border-border py-2" key={entry.time}>
                {new Date(entry.time).toLocaleString()} · {entry.label} · {entry.moved} recycled ({formatBytes(entry.bytes)}) · {entry.skipped} unconfirmed · free space {deltaText(entry.delta)}
            </p>)}
        </Panel>
    </div>;
}

function SelectionSummary({rows,selected,count}:{
    rows:{name:string;bytes:number}[];selected:Set<string>;count:number
}) {
    const {bytes,hidden}=displayedSummary(rows,selected,count);
    return <div className="mb-3 text-sm" role="status">
        <p>{rows.length} displayed · {formatBytes(bytes)}</p>
        {hidden>0 && <p className="text-amber-400">{hidden} selected outside the displayed list. Review all selections before recycling.</p>}
    </div>;
}
