import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ListChecks } from "lucide-react";
import Panel from "../ui/Panel";
import useDefinitions from "../../store/useDefinitions";
import useEngine from "../../store/useEngine";
import useClamAVStore from "../../store/useClamAVStore";
import useSettingsStore from "../../store/useSettingsStore";
import useScanStore from "../../store/useScanStore";
import { isScanActive } from "../../utils/scanState";
import { installationState, definitionIssues, setupStep, type Setup } from "../../utils/clamSetup";

const button = "rounded-lg border border-border bg-background px-3 py-2 hover:text-accent disabled:opacity-40";
const install = "winget install --id Cisco.ClamAV --exact --source winget --interactive --no-upgrade";

export default function ClamSetup() {
    const [setup, setSetup] = useState<Setup | null>(null);
    const [confirmation, setConfirmation] = useState(false);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState("");
    const [messages, setMessages] = useState<string[]>([]);
    const { info, baseline, verify, integrity, message, checking, phase, refresh, update, error: definitionsError } = useDefinitions();
    const { status, loading, refreshStatus, error: statusError } = useClamAVStore();
    const { action, control, error: engineError } = useEngine();
    const scanning = useScanStore(s => isScanActive(s.status));
    const enabled = useSettingsStore(s => s.enableClamAV);
    const toggle = useSettingsStore(s => s.setEnableClamAV);
    const busy = working || loading || checking || !!phase || !!action || scanning || !!status?.starting;
    const step = setup ? setupStep(setup, status, info, enabled) : "Checking setup";
    const stopped = !!status && !status.running && !status.managedPid && !status.starting;

    useEffect(() => {
        let active = true;
        void refreshStatus();
        void refresh();
        invoke<Setup>("inspect_clamav_setup").then(data => { if (active) setSetup(data); })
            .catch(e => { if (active) setError(String(e)); });
        return () => { active = false; };
    }, [refresh, refreshStatus]);

    async function run(mode: "refresh" | "create" | "repair") {
        if (busy) return;
        setWorking(true);
        setConfirmation(false);
        setError("");
        setMessages([]);
        try {
            if (mode !== "refresh") {
                const changes = await invoke<string[]>("prepare_clamav", { repair: mode === "repair" });
                setMessages(changes.length ? changes : ["Checked folders. Existing settings preserved."]);
            }
            setSetup(await invoke<Setup>("inspect_clamav_setup"));
            await Promise.all([refresh(), refreshStatus()]);
        } catch (reason) {
            setError(String(reason));
        } finally { setWorking(false); }
    }

    return <Panel className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-3">
            <ListChecks className="text-accent" size={22}/>
            <h2 className="flex-1 text-lg font-semibold">ClamAV setup</h2>
            <span aria-live="polite" className={step === "Ready" ? "text-emerald-400" : "text-amber-400"}>{phase || step}</span>
            <button className={button} disabled={busy} onClick={() => void run("refresh")}>Recheck</button>
        </div>
        {setup && <>
            <dl className="grid grid-cols-2 gap-4 rounded-xl bg-background p-4 lg:grid-cols-4">
                {[
                    ["Engine", setup.daemon ? "Installed" : "Missing"],
                    ["FreshClam", setup.updater ? "Installed" : "Missing"],
                    ["Configuration", setup.issues.length ? "Check settings" : setup.missing.length ? "Incomplete" : "Present"],
                    ["Local definitions", !info ? "Unknown" : info.invalid.length || info.missing.length ? "Incomplete" : "Daily " + info.daily],
                ].map(([title,value]) => <div key={title}><dt className="text-xs text-muted">{title}</dt><dd className="font-medium">{value}</dd></div>)}
            </dl>
            {step === "External engine" ? <p>Soap detected an independently managed engine. Its database and configuration may differ from the local files shown here. Manage it through its owner.</p> : <>
                {step === "Install ClamAV" && installationState(setup) === "partial" && <p role="alert">
                    Only {setup.daemon ? "clamd.exe" : "freshclam.exe"} was found. Stop any managed engine, then repair ClamAV in Windows Installed apps if available, or rerun the official installer. Keep your configuration and choose Recheck.
                </p>}
                {step === "Install ClamAV" && installationState(setup) === "missing" && <div className="space-y-2">
                    <p>Install ClamAV for Windows in <code className="selectable">C:\Program Files\ClamAV</code>. Run this in PowerShell, complete the installer, then choose Recheck.</p>
                    <code className="selectable block break-all rounded-lg bg-background p-3">{install}</code>
                    <button className={button} onClick={async () => {
                        try {
                            await navigator.clipboard.writeText(install);
                            setMessages(["Command copied. Run it in PowerShell, then choose Recheck."]);
                        } catch { setError("Select the command above and copy it manually."); }
                    }}>Copy install command</button>
                    <p className="selectable text-muted">Alternatively download the Windows installer from https://www.clamav.net/downloads</p>
                </div>}
                {installationState(setup) === "installed" && <>
                {!!setup.missing.length && <p>Missing · {setup.missing.join(", ")}</p>}
                {setup.issues.map(issue => <p key={issue} className="break-all text-amber-400">{issue}</p>)}
                {(setup.missing.length > 0 || setup.issues.length > 0) && <div className="space-y-2">
                    {!stopped && <p>Stop the managed engine below before changing configuration.</p>}
                    {!!setup.missing.length && <button className={button} disabled={busy || !stopped} onClick={() => void run("create")}>Create missing files and folders</button>}
                    {!!setup.issues.length && (confirmation ? <div className="space-y-2">
                        <p className="text-amber-400">Repair backs up and replaces invalid configuration files with Soap defaults. Custom settings in those files, including private mirrors, will need to be reapplied. Missing files are also created.</p>
                        <button disabled={busy || !stopped} className={button} onClick={() => void run("repair")}>Back up and repair</button>
                        <button className="ml-4" onClick={() => setConfirmation(false)}>Cancel</button>
                    </div> : <button disabled={busy || !stopped} className={button} onClick={() => setConfirmation(true)}>Review repair</button>)}
                </div>}
                {info && definitionIssues(info).map(line => <p key={line} className="text-amber-400">{line}</p>)}
                {step === "Check definitions" && <p>Choose Recheck to read the local databases.</p>}
                {step === "Check for updates" && <p>The daily database is over 72 hours old or its build date is unavailable. Check FreshClam for updates.</p>}
                {(step === "Update definitions" || step === "Check for updates" || step === "Database mismatch") &&
                    <button className={button} disabled={busy || !info?.ready} onClick={() => void update()}>Update definitions</button>}
                {baseline && info?.ready && <button className={button} disabled={busy} onClick={() => void verify()}>Verify against last successful update</button>}
                {integrity && <p role="status">{integrity}</p>}
                {message && <p role="status">{message}</p>}
                {step === "Database mismatch" && <p>Loaded and local daily versions differ. After updating, restart the managed engine below if needed.</p>}
                {step === "Engine unresponsive" && <p>Stop the managed engine below and check logs before restarting.</p>}
                {step === "Start engine" && <button className={button} disabled={busy} onClick={() => void control(true)}>Start engine</button>}
                </>}
                {status?.managedPid && !status.starting && ["Database mismatch","Engine unresponsive","Create configuration","Review configuration","Install ClamAV"].includes(step) &&
                    <button className={button} disabled={busy} onClick={() => void control(false)}>Stop Soap-managed engine</button>}
            </>}
            {(step === "Scanning disabled" || step === "External engine") && !enabled &&
                <button className={button} disabled={busy} onClick={() => toggle(true)}>Enable ClamAV for future scans</button>}
            {step === "Ready" && <p role="status">Engine responding · daily database {info?.daily} · ClamAV enabled for future scans.</p>}
            <p className="selectable break-all text-xs text-muted">Local configuration and logs · {setup.root}</p>
        </>}
        {messages.map(m => <p key={m} role="status" className="selectable break-all text-accent">{m}</p>)}
        {Array.from(new Set([error,statusError,engineError,definitionsError].filter(Boolean))).map(e =>
            <p key={e} role="alert" className="break-words text-amber-400">{e}</p>)}
    </Panel>;
}
