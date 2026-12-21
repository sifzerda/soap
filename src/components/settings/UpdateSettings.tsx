import { Channel, invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import Panel from "../ui/Panel";
import useScanStore from "../../store/useScanStore";
import { isScanActive } from "../../utils/scanState";

const useUpdate = create(() => ({ busy: false, version: "", message: "", percent: null as number | null }));

async function request(expected: string | null) {
    if (useUpdate.getState().busy) return;
    const set = useUpdate.setState;
    set({ busy: true, message: "Checking GitHub Releases…", version: "", percent: null });
    let active = true;
    try {
        const progress = new Channel<[number, number | null]>();
        progress.onmessage = ([bytes, total]) => {
            if (active) set({ percent: total ? Math.min(100, bytes * 100 / total) : null,
                message: "Downloaded " + (bytes / 1048576).toFixed(1) + " MiB" });
        };
        const version = await invoke<string | null>("soap_update", { expected, progress });
        if (!version) set({ message: "No newer release available." });
        else if (expected) set({ message: "Installer started." });
        else set({ version, message: "Soap " + version + " is available. Installation closes Soap." });
    } catch (error) {
        set({ message: "Update request failed. " + String(error) });
    } finally {
        active = false;
        set({ busy: false, percent: null });
    }
}

export default function UpdateSettings() {
    const { busy, version, message, percent } = useUpdate();
    const scanning = useScanStore(s => isScanActive(s.status));
    const style = "rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-50";
    return <Panel className="space-y-3 text-sm">
        <h2 className="text-lg font-semibold">Soap updates</h2>
        <p className="text-muted">Manually check GitHub Releases for a signed Windows update.</p>
        <div className="flex flex-wrap gap-3">
            <button className={style} disabled={busy} onClick={() => request(null)}>Check for updates</button>
            {version && <button className={style} disabled={busy || scanning} onClick={() => request(version)}>
                Download and install {version}
            </button>}
        </div>
        {percent !== null && <progress aria-label="Download progress" max={100} value={percent} />}
        <p role="status">{message}</p>
    </Panel>;
}
