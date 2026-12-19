import { useEffect } from "react";
import { Database, Download, LoaderCircle, RefreshCw } from "lucide-react";
import Panel from "../ui/Panel";
import useEngine from "../../store/useEngine";
import useDefinitions from "../../store/useDefinitions";
import useClamAVStore from "../../store/useClamAVStore";
import useScanStore from "../../store/useScanStore";
import { formatBytes } from "../../utils/formatBytes";

const date = (value?: number | null) => value ? new Date(value).toLocaleString() : "No record";

export default function DefinitionSettings() {
    const { info, checking, phase, error, message, lastCheck, lastChange, refresh, update } = useDefinitions();
    const engine = useClamAVStore((state) => state.status);
    const scanning = useScanStore((s) => s.status === "scanning" || s.status === "paused");
    const engineBusy = useEngine((s) => !!s.action);
    const busy = !!phase || checking;
    const stale = info?.built && Date.now() - info.built > 72 * 3600000;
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
                <button disabled={busy || engineBusy || scanning || !info?.ready} onClick={update}
                    className="flex items-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-zinc-950">
                    {phase ? <LoaderCircle className="animate-spin" size={17} /> : <Download size={17} />}
                    {phase ? "Updating…" : "Update definitions"}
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
            <div aria-live="polite" className="space-y-2 text-sm text-amber-400">
                {scanning && <p>Finish or cancel the scan before updating.</p>}
                {info && !info.ready && <p>Check the Stage 7A installation of FreshClam and Soap’s freshclam.conf.</p>}
                {!!info?.missing.length && <p>Missing or unreadable definitions: {info.missing.join(", ")}</p>}
                {!!stale && <p>The daily database is over 72 hours old. Check for updates.</p>}
                {!!mismatch && !phase && <p>The running engine has not confirmed the installed daily version.</p>}
                {phase && <p className="text-accent">{phase}</p>}
                {message && <p className="text-heading">{message}</p>}
                {error && <p role="alert" className="selectable break-words text-red-400">{error}</p>}
            </div>
            <p className="mt-3 text-xs text-muted">Activity times cover updates run from Soap. Refresh reads local status only.</p>
        </Panel>
    );
}
