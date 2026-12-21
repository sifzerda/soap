import EngineControls from "./EngineControls";
import useEngine from "../../store/useEngine";
import useSettingsStore from "../../store/useSettingsStore";
// src/components/settings/ClamAVSettings.tsx

import { useEffect } from "react";

import {
    ShieldCheck,
    ShieldAlert,
    RefreshCw,
    Database,
    CalendarDays,
    Cpu,
    HardDrive,
} from "lucide-react";

import Panel from "../ui/Panel";
import useClamAVStore from "../../store/useClamAVStore";

export default function ClamAVSettings() {
    const enabled = useSettingsStore((state) => state.enableClamAV);
    const toggle = useSettingsStore((state) => state.setEnableClamAV);
    const status = useClamAVStore((state) => state.status);
    const loading = useClamAVStore((state) => state.loading);
    const error = useClamAVStore((state) => state.error);
    const refreshStatus = useClamAVStore((state) => state.refreshStatus);

    useEffect(() => {
        refreshStatus();
    }, [refreshStatus]);

    const running = status?.running;
    const manual = useEngine((s) => s.mode === "manual");

    const information = [
        {
            label: "Installation",
            value: status
                ? status.installed ? "Detected" : "Not found at default location"
                : "Checking...",
            icon: HardDrive,
        },
        {
            label: "Engine version",
            value: status?.version ?? "Unavailable",
            icon: Cpu,
        },
        {
            label: "Database version",
            value: status?.databaseVersion ?? "Unavailable",
            icon: Database,
        },
        {
            label: "Database date",
            value: status?.databaseDate ?? "Unavailable",
            icon: CalendarDays,
        },
    ];

    return (
        <Panel>
            <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className={`rounded-xl p-3 ${
                        running
                            ? "bg-emerald-400/10 text-emerald-400"
                            : "bg-amber-400/10 text-amber-400"
                    }`}>
                        {running ? (
                            <ShieldCheck size={28} />
                        ) : (
                            <ShieldAlert size={28} />
                        )}
                    </div>

                    <div>
                        <h2 className="text-lg font-semibold">
                            ClamAV
                        </h2>

                        <p className={`mt-1 text-xs ${
                            running ? "text-emerald-400" : "text-amber-400"
                        }`}>
                            {loading && !status
                                ? "Checking engine..."
                                : running
                                    ? "Engine connected"
                                    : status?.starting ? "Starting engine" : "Not connected"}
                        </p>
                    </div>
                </div>

                <button
                    onClick={refreshStatus}
                    disabled={loading}
                    className="flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm hover:bg-hover"
                >
                    <RefreshCw
                        size={16}
                        className={loading ? "animate-spin" : ""}
                    />

                    Refresh
                </button>
            </div>

            <EngineControls />
            <details className="my-4 space-y-2 text-sm">
                <summary className="cursor-pointer font-semibold">Archive inspection · ZIP, RAR and 7z</summary>
                <p>ClamAV inspects nested content when enabled and configured. RAR support depends on the installed engine. Soap never extracts members into the scanned folder.</p>
                <p className="text-muted">The optional Soap profile caps recursion at 8, files at 5,000, and scan data at 256 MiB per input. The stream and individual file caps are 100 MiB. Actual limits depend on the running daemon.</p>
                <p>Encryption and limit alerts indicate incomplete coverage. File actions apply to the whole archive.</p>
            </details>
            <div className="divide-y divide-border">
                {information.map(({ label, value, icon: Icon }) => (
                    <div
                        key={label}
                        className="flex items-center justify-between gap-4 py-4"
                    >
                        <div className="flex items-center gap-3 text-sm text-muted">
                            <Icon size={17} />
                            {label}
                        </div>

                        <span className="selectable text-right text-sm">
                            {value}
                        </span>
                    </div>
                ))}
            </div>

            {(error || (status?.error && status.managedPid && !status.starting)) && (
                <div className="selectable mt-4 rounded-lg border border-amber-400/20 bg-amber-400/5 p-4 text-xs leading-5 text-amber-400">
                    {error || status?.error}
                </div>
            )}

            <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 border-t border-border pt-5">
                <span>
                    Use ClamAV for future scans
                    <span className="mt-1 block text-xs text-muted">Files up to 100 MiB are eligible within your configured size limit.</span>
                </span>
                <input type="checkbox" className="size-5 accent-cyan-400" checked={enabled} onChange={(event) => toggle(event.target.checked)} />
            </label>
            {enabled && manual && !running && !loading && <p className="mt-3 text-sm text-amber-400">ClamAV checks are unavailable until you start the engine.</p>}
        </Panel>
    );
}
