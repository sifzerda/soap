import { isScanActive } from "../../utils/scanState";
import { schedules, nextCheck, definitionDisplay } from "../../utils/definitionSchedule";
import { useEffect, useState } from "react";
import { Database, Download, LoaderCircle, RefreshCw } from "lucide-react";
import Panel from "../ui/Panel";
import useEngine from "../../store/useEngine";
import useDefinitions from "../../store/useDefinitions";
import useClamAVStore from "../../store/useClamAVStore";
import useScanStore from "../../store/useScanStore";
import { formatBytes } from "../../utils/formatBytes";

const date = (value?: number | null) => value ? new Date(value).toLocaleString() : "No record";

export default function DefinitionSettings() {
    const { info, checking, phase, error, message, lastCheck, lastChange, refresh, update, hours, schedule, retry, history, baseline, verify, integrity } = useDefinitions();
    const engine = useClamAVStore((state) => state.status);
    const scanning = useScanStore((s) => isScanActive(s.status));
    const engineBusy = useEngine((s) => !!s.action);
    const busy = !!phase || checking;
    const [now, setNow] = useState(Date.now);
    const due = nextCheck(hours, lastCheck, retry);
    const { stale, dueNow, next } = definitionDisplay(now, info?.built, due);
    useEffect(() => {
        const sync = () => setNow(Date.now());
        sync();
        window.addEventListener("focus", sync);
        return () => window.removeEventListener("focus", sync);
    }, [due, info?.built]);

    useEffect(() => {
        if (!Number.isFinite(next)) return;
        const delay = Math.max(0, Math.min(next - Date.now(), 2_147_483_647));
        const timer = window.setTimeout(() => setNow(Date.now()), delay);
        return () => window.clearTimeout(timer);
    }, [next, now]);
    const mismatch = engine?.running && info?.daily && engine.databaseVersion !== String(info.daily);

    useEffect(() => { void refresh(); }, [refresh]);

    return (
        <Panel>
            <div className="flex flex-wrap items-center gap-3">
                <Database className="text-accent" size={22} />
                <h2 className="flex-1 text-lg font-semibold">Virus definitions</h2>
                <button aria-label="Refresh local definitions" disabled={busy} className="rounded-lg bg-background p-3"
                    onClick={() => { void refresh(); void useClamAVStore.getState().refreshStatus(); }}>
                    <RefreshCw size={16} className={checking ? "animate-spin" : ""} />
                </button>
                <button disabled={busy || engineBusy || scanning || !info?.ready} onClick={() => void update()}
                    className="flex items-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-zinc-950">
                    {phase ? <LoaderCircle className="animate-spin" size={17} /> : <Download size={17} />}
                    {phase ? "Working…" : "Update definitions"}
                </button>
            </div>
            <dl className="my-5 grid grid-cols-2 gap-4 rounded-xl bg-background p-4 text-sm lg:grid-cols-3">
                {[
                    ["Daily version on disk", info?.daily ?? "Unavailable"],
                    ["Daily version in use", engine?.databaseVersion ?? "Unconfirmed"],
                    ["Database size", info ? formatBytes(info.bytes) : "—"],
                    ["Daily database built", date(info?.built)],
                    ["Last successful check", date(lastCheck)],
                    ["Last daily version change", date(lastChange)],
                ].map(([key, value]) => (
                    <div key={key}><dt className="mb-1 text-xs text-muted">{key}</dt><dd>{value}</dd></div>
                ))}
            </dl>
            <div className="my-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="text-muted"><tr><th>Database</th><th>Version</th><th>Signatures</th><th>Built</th></tr></thead>
                    <tbody>{info?.databases.map(db => <tr key={db.name} className="border-t border-border">
                        <td className="py-2">{db.file}</td><td>{db.version}</td><td>{db.signatures.toLocaleString()}</td><td>{date(db.built)}</td>
                    </tr>)}</tbody>
                </table>
                <p className="mt-2 text-xs text-muted">Counts come from the newest readable header for each database on disk.</p>
            </div>
            <div className="my-4 flex flex-wrap items-center gap-3 text-sm">
                <label>Automatic checks
                    <select className="ml-2 rounded-lg bg-background p-2" value={hours} onChange={e => schedule(Number(e.target.value))}>
                        {schedules.map(n => <option key={n} value={n}>{n ? "Every " + n + " hours" : "Off"}</option>)}
                    </select>
                </label>
                <button className="rounded-lg border border-border px-3 py-2 disabled:opacity-50" disabled={!baseline || scanning || busy || engineBusy} onClick={() => void verify()}>Verify local files</button>
            </div>
            <p className="mb-3 text-xs text-muted">Checks run while Soap is open and idle. {due !== null && (dueNow ? "Due at the next idle check." : (retry ? "Retry after " : "Next check after ") + date(due))}</p>
            <p className="mb-3 text-xs text-muted">Each successful FreshClam check saves a new SHA-256 baseline. Verification detects later changes to the selected files. It cannot establish authenticity.</p>
            <div aria-live="polite" className="space-y-2 text-sm text-amber-400">
                {integrity && <p className="text-heading">{integrity}</p>}
                {!!info?.invalid.length && <p>Invalid database files: {info.invalid.join(", ")}</p>}
                {scanning && <p>Finish or cancel the scan before updating.</p>}
                {info && !info.ready && <p>Check the Stage 7A installation of FreshClam and Soap’s freshclam.conf.</p>}
                {!!info?.missing.length && <p>Missing or unreadable definitions: {info.missing.join(", ")}</p>}
                {!!stale && <p>The daily database is over 72 hours old. Check for updates.</p>}
                {!!mismatch && !phase && <p>The running engine has not confirmed the installed daily version.</p>}
                {phase && <p className="text-accent">{phase}</p>}
                {message && <p className="text-heading">{message}</p>}
                {error && <p role="alert" className="selectable break-words text-red-400">{error}</p>}
            </div>
            <details className="mt-4 text-sm">
                <summary className="cursor-pointer">Update history ({history.length} of 50)</summary>
                {history.map(row => <div className="mt-3 border-t border-border pt-2" key={row.time}>
                    <p className={row.success ? "text-accent" : "text-red-400"}>{date(row.time)} · {row.automatic ? "Scheduled" : "Manual"} · {row.success ? "Check succeeded" : "Failed"}</p>
                    <p className="selectable break-words text-muted">{row.detail}</p>
                </div>)}
            </details>
            <p className="mt-3 text-xs text-muted">Activity times cover updates run from Soap. Refresh reads local status only.</p>
        </Panel>
    );
}
