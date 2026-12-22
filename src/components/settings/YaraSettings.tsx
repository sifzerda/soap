import starterRules from "../../rules/pdf-review.yar?raw";
import { appendStarter } from "../../utils/yaraDraft";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FileSearch, LoaderCircle } from "lucide-react";
import Panel from "../ui/Panel";
import useYaraStore from "../../store/useYaraStore";
import type { YaraStats } from "../../types/scanner";

export default function YaraSettings() {
    const { enabled, custom, source, previous, count, fingerprint, enable, select, save } = useYaraStore();
    const [draft, setDraft] = useState(source);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const bytes = new TextEncoder().encode(draft).length;

    async function validate(commit: boolean) {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const result = await invoke<YaraStats>("validate_yara", { source: draft });
            if (!commit) {
                setNotice("Valid draft · " + result.rules + " rules. Active selection unchanged.");
                return;
            }
            save(draft, result.rules, result.fingerprint);
            setNotice("Rules saved and selected. " + (enabled ? "Applies to your next scan." : "Enable YARA-X to use them."));
        } catch (reason) {
            setError(String(reason));
        } finally {
            setBusy(false);
        }
    }

    return (
        <Panel>
            <div className="flex items-center gap-3">
                <FileSearch className="text-accent" size={22} />
                <h2 className="flex-1 text-lg font-semibold">YARA-X</h2>
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                    Enable for future scans
                    <input type="checkbox" checked={enabled} onChange={(e) => enable(e.target.checked)} className="size-5 accent-cyan-400" />
                </label>
            </div>
            <p className="mt-3 text-sm text-muted">Checks complete files up to 8 MiB within the scan size limit. Matches are for review only.</p>
            <label className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
                Rule set
                <select disabled={busy} value={custom ? "custom" : "demo"} onChange={(e) => { select(e.target.value === "custom"); setNotice(""); }}
                    className="rounded-lg border border-border bg-background px-4 py-2">
                    <option value="demo">Soap demo · test only</option>
                    <option value="custom" disabled={!source}>Local rules · {count}</option>
                </select>
            </label>
            {!custom ? (
                <p className="mt-3 text-xs text-amber-400">The demo only matches a file containing exactly <code className="selectable">SOAP-YARAX-SAFE-TEST-2026</code> without a newline. It provides no malware coverage.</p>
            ) : (
                <p title={fingerprint} className="selectable mt-3 truncate font-mono text-xs text-muted">Saved rule set · {fingerprint}</p>
            )}
            <details className="mt-5 border-t border-border pt-4">
                <summary className="cursor-pointer text-sm font-medium">Edit local rules</summary>
                <p className="my-3 text-xs leading-5 text-muted">Paste trusted YARA source. Up to 64 rules, 64 KiB total. Includes and optional analysis modules are disabled. Saving replaces the local set. Unsaved edits are lost when you leave Settings.</p>
                <div className="mb-3 flex flex-wrap gap-4 text-sm text-accent">
                    <button disabled={busy} onClick={() => {
                        setNotice(""); setError("");
                        try { setDraft(appendStarter(draft, starterRules)); }
                        catch (e) { setError(e instanceof Error ? e.message : String(e)); }
                    }}>Append PDF review rules</button>
                    {previous && <button disabled={busy || draft !== source} onClick={() => {
                        setDraft(previous); setError(""); setNotice("Previous version loaded as a draft. Validate and save to apply.");
                    }}>Load previous version</button>}
                </div>
                <p className="mb-3 text-xs text-muted">The optional PDF rules flag script and open-action markers or embedded-file and launch markers. Legitimate documents can match. Compressed or encoded content may be missed.</p>
                <textarea aria-label="Local YARA rules" value={draft} disabled={busy} spellCheck={false} rows={9}
                    className="w-full resize-y rounded-lg border border-border bg-background p-3 font-mono text-xs"
                    placeholder="Paste rule source here" onChange={(e) => { setDraft(e.target.value); setError(""); setNotice(""); }} />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="mr-auto text-xs text-muted">{bytes.toLocaleString()} / 65,536 bytes</span>
                    <button className="text-sm text-muted" disabled={busy} onClick={() => {setDraft(source); setError(""); setNotice("");}}>Discard edits</button>
                    <button className="text-sm text-accent" disabled={busy || !draft.trim() || bytes > 65536}
                        onClick={() => void validate(false)}>Check draft</button>
                    <button className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-zinc-950"
                        disabled={busy || !draft.trim() || bytes > 65536} onClick={() => void validate(true)}>
                        {busy && <LoaderCircle size={15} className="animate-spin" />}Validate and save
                    </button>
                </div>
                {notice && <p role="status" className="mt-3 text-sm text-accent">{notice}</p>}
                {error && <pre role="alert" className="selectable mt-3 max-h-52 overflow-auto whitespace-pre-wrap break-all text-xs text-amber-400">{error}</pre>}
            </details>
        </Panel>
    );
}
