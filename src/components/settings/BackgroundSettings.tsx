import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Monitor } from "lucide-react";
import Panel from "../ui/Panel";

interface Preferences {
    available: boolean;
    minimise: boolean;
    close: boolean;
    startup: boolean | null;
    warning: string | null;
}

const options = [
    ["minimise", "Minimise to tray", "Hide the taskbar window when you minimise Soap."],
    ["close", "Close to tray", "Keep Soap running when you close the window. Use Quit Soap in the tray to exit."],
    ["startup", "Open Soap at sign-in", "Launch the release application visibly when you sign in to Windows."],
] as const;

export default function BackgroundSettings() {
    const [prefs, setPrefs] = useState<Preferences | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    async function configure(setting: string | null, enabled: boolean | null) {
        setSaving(true);
        setError("");
        try {
            setPrefs(await invoke<Preferences>("background_settings", { setting, enabled }));
        } catch (e) {
            setError(String(e));
        } finally {
            setSaving(false);
        }
    }

    useEffect(() => { void configure(null, null); }, []);

    return <Panel className="space-y-4 text-sm">
        <h2 className="flex items-center gap-3 text-lg font-semibold">
            <Monitor className="text-accent" size={22} />Background activity
        </h2>
        <p className="text-muted">Scheduled scans and definition checks continue while Soap is in the tray. Click its icon to reopen the window.</p>
        {prefs && !prefs.available && <p className="text-amber-400">Tray unavailable. Normal window controls remain active.</p>}
        {prefs && options.map(([name, label, description]) => {
            const checked = !!prefs[name];
            const disabled = name === "startup" ? prefs.startup === null : !prefs.available;
            return <div key={name} className="flex items-center justify-between gap-5 border-t border-border pt-4">
                <div>
                    <h3 className="font-medium">{label}</h3>
                    <p className="mt-1 text-muted">{name === "startup" && disabled
                        ? prefs.warning || "Available in the release build."
                        : description}</p>
                </div>
                <button role="switch" aria-label={label} aria-checked={checked} disabled={saving || disabled}
                    onClick={() => void configure(name, !checked)}
                    className={`relative h-6 w-11 shrink-0 rounded-full disabled:opacity-40 ${checked ? "bg-accent" : "bg-zinc-700"}`}>
                    <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${checked ? "left-6" : "left-1"}`} />
                </button>
            </div>;
        })}
        {error && <p role="alert" className="text-red-400">{error} <button onClick={() => void configure(null, null)}>Retry</button></p>}
    </Panel>;
}
