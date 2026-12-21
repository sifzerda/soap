import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Database } from "lucide-react";
import useSettingsStore from "../../store/useSettingsStore";
import useScanStore from "../../store/useScanStore";
import { isScanActive } from "../../utils/scanState";
import Panel from "../ui/Panel";

export default function CacheSettings() {
    const enabled = useSettingsStore(s => s.incremental);
    const toggle = useSettingsStore(s => s.setIncremental);
    const scanning = useScanStore(s => isScanActive(s.status));
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [confirm, setConfirm] = useState(false);
    async function manage(clear: boolean) {
        setBusy(true);
        setConfirm(false);
        try {
            const count = await invoke<number>("scan_cache", { clear });
            setMessage(clear ? "Cache cleared. History and quarantine are unchanged." : count.toLocaleString() + " stored entries, including any awaiting expiry.");
        } catch (reason) { setMessage(String(reason)); }
        finally { setBusy(false); }
    }
    return <Panel className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
            <Database className="text-accent" size={22}/>
            <h2 className="flex-1 text-lg font-semibold">Incremental scanning</h2>
            <label className="flex items-center gap-2">Enable for future scans
                <input type="checkbox" checked={enabled} onChange={e => toggle(e.target.checked)} className="size-5 accent-cyan-400"/>
            </label>
        </div>
        <p>Soap reads each eligible file and checks its SHA-256 before reusing a previous no-match result. This can reduce repeat engine work on manual and scheduled scans.</p>
        <p className="text-muted">Up to 100,000 entries · 24 hours · files up to 8 MiB. Recognised ZIP, RAR and 7z files and Explorer scans always use fresh checks. External ClamAV sessions bypass the cache.</p>
        <p className="text-muted">Use a fresh scan when you need current engine verdicts. Turning this off leaves existing entries on disk.</p>
        <div className="flex flex-wrap items-center gap-4">
            <button className="text-accent" disabled={busy || scanning} onClick={() => void manage(false)}>Check cache size</button>
            {confirm ? <>
                <button className="text-amber-400" disabled={busy || scanning} onClick={() => void manage(true)}>Confirm clear cache</button>
                <button onClick={() => setConfirm(false)}>Cancel</button>
            </> : <button disabled={scanning || busy} onClick={() => setConfirm(true)}>Clear cache</button>}
            {scanning && <span className="text-muted">Cache controls are available after the scan.</span>}
        </div>
        {message && <p role="status" className="text-muted">{message}</p>}
    </Panel>;
}
