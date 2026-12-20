import { isScanActive } from "../../utils/scanState";
import { Play, Square, LoaderCircle } from "lucide-react";
import useEngine from "../../store/useEngine";
import useScanStore from "../../store/useScanStore";
import useClamAVStore from "../../store/useClamAVStore";
import useDefinitions from "../../store/useDefinitions";

export default function EngineControls() {
    const { mode, idle, action, error, control, setMode, setIdle } = useEngine();
    const status = useClamAVStore((s) => s.status);
    const scanning = useScanStore((s) => isScanActive(s.status));
    const updating = useDefinitions((s) => Boolean(s.phase));
    const owned = !!status?.managedPid;
    const external = !owned && !!status?.running;
    const busy = !!action || status?.starting;
    const select = "rounded-lg border border-border bg-background px-3 py-2 text-sm";

    return (
        <section className="my-5 space-y-4 rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-4">
                <div aria-live="polite">
                    <h3 className="text-sm font-semibold">{external ? "Managed outside Soap" : owned ? "Started by Soap" : "Local ClamAV engine"}</h3>
                    <p className="mt-1 text-xs text-muted">
                        {busy ? (action === "stopping" ? "Stopping engine…" : "Starting ClamAV and loading definitions…")
                            : external ? "Soap can use this engine but cannot shut it down."
                            : owned ? "Process " + status?.managedPid + " · Stops when Soap closes" : "Manual controls apply immediately."}
                    </p>
                </div>
                {!external && (
                    <button onClick={() => control(!owned)} disabled={busy || scanning || updating || !status || (!owned && !status.installed)}
                        className="flex shrink-0 items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950">
                        {busy ? <LoaderCircle className="animate-spin" size={16} /> : owned ? <Square size={16} /> : <Play size={16} />}
                        {busy ? "Please wait" : owned ? "Stop engine" : "Start engine"}
                    </button>
                )}
            </div>
            <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
                Automatic startup
                <select className={select} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                    <option value="scan">When a scan starts</option>
                    <option value="launch">On launch and before scans</option>
                    <option value="manual">Manual only</option>
                </select>
            </label>
            <label className="flex flex-wrap items-center justify-between gap-2 text-sm">
                Stop after inactivity
                <select className={select} value={idle} onChange={(e) => void setIdle(Number(e.target.value))}>
                    {[5, 10, 15, 30, 60, 0].map((n) => <option key={n} value={n}>{n ? n + " minutes" : "Keep running until exit"}</option>)}
                </select>
            </label>
            <p className="text-xs leading-5 text-muted">Automatic startup requires ClamAV scanning to be enabled. Idle shutdown applies only to Soap’s own process. Scans, paused scans and updates prevent idle shutdown.</p>
            {error && <p className="selectable text-sm text-amber-400" role="alert">{error}</p>}
        </section>
    );
}
