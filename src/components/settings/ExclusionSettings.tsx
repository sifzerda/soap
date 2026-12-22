import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { FolderMinus, X } from "lucide-react";
import useExclusions, { useCleanupExclusions } from "../../store/useExclusions";
import { MAX_RULES, type Exclusion } from "../../utils/exclusions";
import Panel from "../ui/Panel";

const button = "rounded-lg border border-border bg-background px-3 py-2 hover:text-accent disabled:opacity-50";

export default function ExclusionSettings({ cleanup = false }: { cleanup?: boolean }) {
    const useRules = cleanup ? useCleanupExclusions : useExclusions;
    const { rules, add, remove } = useRules();
    const [ext, setExt] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function addEntry(kind: Exclusion["kind"]) {
        setBusy(true);
        setError("");
        try {
            const value = kind === "extension" ? ext : await open({
                directory: kind === "folder", multiple: false, title: "Choose a " + kind + " to exclude",
            });
            if (value === null) return;
            add({ kind, value });
            if (kind === "extension") setExt("");
        } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
        finally { setBusy(false); }
    }

    return <Panel className="space-y-4 text-sm">
        <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-3 text-lg font-semibold"><FolderMinus className="text-accent" size={22}/>{cleanup ? "Cleanup exclusions" : "Scan exclusions"}</h2>
            <span className="text-xs tabular-nums text-muted">{rules.length} / {MAX_RULES}</span>
        </div>
        <p className="text-muted">{cleanup ? "Spritz hides these items from future previews. Soap has independent exclusions." : "Excluded items receive no malware checks. Changes apply from the next scan, including scheduled and Explorer scans."} Folder rules include all subfolders.</p>
        <div className="flex flex-wrap gap-2">
            <button className={button} disabled={busy} onClick={() => void addEntry("file")}>Add file</button>
            <button className={button} disabled={busy} onClick={() => void addEntry("folder")}>Add folder</button>
            <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void addEntry("extension"); }}>
                <input aria-label="File extension" placeholder=".log" className="w-24 rounded-lg border border-border bg-background px-3" value={ext} onChange={e => setExt(e.target.value)}/>
                <button className={button} disabled={busy || !ext.trim()}>Add extension</button>
            </form>
        </div>
        {error && <p role="alert" className="text-red-400">{error}</p>}
        {!rules.length ? <p className="text-muted">No exclusions configured.</p> :
            <ul className="max-h-60 divide-y divide-border overflow-y-auto">
                {rules.map(rule => <li key={rule.kind + rule.value} className="flex items-center gap-3 py-2">
                    <span className="w-16 shrink-0 text-xs capitalize text-muted">{rule.kind}</span>
                    <span className="min-w-0 flex-1 break-all">{rule.kind === "extension" && "."}{rule.value}</span>
                    <button aria-label={"Remove " + rule.value} title="Remove exclusion" className="p-2 hover:text-accent"
                        onClick={() => { remove(rule); setError(""); }}><X size={16}/></button>
                </li>)}
            </ul>}
    </Panel>;
}
