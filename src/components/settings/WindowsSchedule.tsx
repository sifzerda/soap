import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Schedule } from "../../utils/scanSchedule";
import { windowsTask, managedTimes } from "../../utils/windowsSchedule";

export default function WindowsSchedule({rows}: {rows: Schedule[]}) {
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [pending, ask] = useState<"apply"|"remove"|null>(null);
    async function manage(operation: "status"|"apply"|"remove") {
        if (busy) return;
        setBusy(true);
        ask(null);
        setMessage("Contacting Windows Task Scheduler…");
        try {
            const times = operation === "apply" ? managedTimes(rows) : [];
            setMessage(await invoke<string>("schedule_task", { operation, rows:times }));
        } catch (e) { setMessage(String(e)); }
        finally { setBusy(false); }
    }
    const style = "rounded-lg border border-border px-3 py-2 disabled:opacity-50";
    async function download() {
        try {
            const {executable} = await invoke<{executable:string|null}>("background_settings",{setting:null,enabled:null});
            if (!executable) throw Error("Open the installed Windows release to export.");
            const xml = windowsTask(rows, executable);
            const link = document.createElement("a");
            const url = URL.createObjectURL(new Blob([xml], {type:"application/xml;charset=utf-8"}));
            link.href = url;
            link.download = "Soap-scans.xml";
            document.body.appendChild(link);
            try { link.click(); } finally { link.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000); }
            setMessage("Download requested. Import Soap-scans.xml in Task Scheduler to activate it.");
        } catch (e) { setMessage(String(e)); }
    }
    return <details className="space-y-3 border-t border-border pt-4">
        <summary className="cursor-pointer">Windows Task Scheduler</summary>
        <p>Open Soap at scheduled times while signed in, even after quitting. Soap may come to the foreground and stays open. This task allows battery use and leaves sleeping PCs asleep.</p>
        <p>Use the installed Windows release. Apply again after editing times or disabling a plan. Remove the task when disabling all plans, moving Soap or uninstalling. Remove any previously imported XML task separately.</p>
        <div className="flex flex-wrap gap-2">
            <button className={style} disabled={busy} onClick={()=>void manage("status")}>Check Windows task</button>
            <button className={style} disabled={busy || !rows.some(r=>r.enabled)} onClick={()=>ask("apply")}>Apply enabled schedules</button>
            <button className={style} disabled={busy} onClick={()=>ask("remove")}>Remove Windows task</button>
        </div>
        {pending && <div className="space-y-2">
            <p>{pending==="apply" ? "Create or replace this edition’s Windows task for your account? It launches Soap.exe at the enabled times." : "Remove this edition’s Windows task? Saved scan plans will still run while Soap is open."}</p>
            <button className={style} onClick={()=>void manage(pending)}>Confirm {pending}</button>
            <button className={style} onClick={()=>ask(null)}>Cancel</button>
        </div>}
        <p>Optional manual setup · Export XML and import it into Task Scheduler only if you are not using the managed task.</p>
        <button className="rounded-lg border border-border px-3 py-2" onClick={download}>Export enabled schedules</button>
        <p role="status">{message}</p>
    </details>;
}
