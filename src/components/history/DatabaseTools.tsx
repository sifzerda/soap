import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export default function DatabaseTools() {
    const [busy, setBusy] = useState(false);
    const [message, show] = useState("");
    async function run(backup: boolean) {
        setBusy(true);
        show("Checking database…");
        try { show(await invoke<string>("history_maintenance", { backup })); }
        catch (e) { show(String(e)); }
        finally { setBusy(false); }
    }
    return <details className="rounded-xl border border-border p-4 text-sm">
        <summary className="cursor-pointer">Database checks and backups</summary>
        <p className="my-3">Each backup creates an unencrypted copy of soap.db beside the original. It may include private file paths. Manage copies manually. Quarantined files are excluded.</p>
        <button disabled={busy} className="mr-5 underline" onClick={() => run(false)}>Check integrity</button>
        <button disabled={busy} className="underline" onClick={() => run(true)}>Create verified backup</button>
        <p role="status" className="break-all">{message}</p>
    </details>;
}
