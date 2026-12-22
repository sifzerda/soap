import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderSearch } from "lucide-react";
import Panel from "../ui/Panel";

export default function ExplorerSettings() {
    const [status, setStatus] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    async function menu(enable: boolean | null) {
        setBusy(true);
        setError("");
        try {
            setStatus(await invoke<string>("explorer_menu", { enable }));
        } catch (e) { setError(String(e)); }
        finally { setBusy(false); }
    }
    useEffect(() => { void menu(null); }, []);

    return <Panel className="space-y-3 text-sm">
        <h2 className="flex items-center gap-3 text-lg font-semibold"><FolderSearch className="text-accent" size={22} />Windows Explorer</h2>
        <p className="text-muted">Add “Scan with Soap Shield” for one file or folder on a fixed local drive. On Windows 11, check Show more options. Requests wait for the current scan to finish.</p>
        {status === "development" && <p>Open the installed release build to manage Explorer integration.</p>}
        {status === "unsupported" && <p>Available on Windows only.</p>}
        {["on", "off", "partial"].includes(status) && <div className="flex flex-wrap items-center gap-4">
            <button role="switch" aria-checked={status === "on"} disabled={busy}
                onClick={() => void menu(status !== "on")}
                className="rounded-lg border border-border bg-background px-4 py-2">
                {status === "on" ? "Disable Scan with Soap Shield" : status === "partial" ? "Repair Scan with Soap Shield" : "Enable Scan with Soap Shield"}
            </button>
            {status === "partial" && <button disabled={busy} onClick={() => void menu(false)}>Remove entries</button>}
            <span className="text-muted">Current user only · Disable before uninstalling Soap.</span>
        </div>}
        {error && <p role="alert" className="text-red-400">{error} <button onClick={() => void menu(null)}>Refresh</button></p>}
    </Panel>;
}
