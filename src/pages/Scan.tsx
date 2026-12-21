import useSettingsStore from "../store/useSettingsStore";
import useExclusions from "../store/useExclusions";
// src/pages/Scan.tsx

import useEngine from "../store/useEngine";
import useDefinitions from "../store/useDefinitions";
import { Zap, HardDrive, FolderSearch, FolderOpen, ScanSearch } from "lucide-react";

import ScanCard from "../components/dashboard/ScanCard";
import ScanProgress from "../components/scanner/ScanProgress";
import Panel from "../components/ui/Panel";
import PerformanceSelector from "../components/scanner/PerformanceSelector";

import useAppStore from "../store/useAppStore";
import useScanStore from "../store/useScanStore";

export default function Scan() {
    const incremental = useSettingsStore(s => s.incremental);
    const ruleCount = useExclusions(state => state.rules.length);
    const selectedScan = useAppStore((state) => state.selectedScan);
    const selectScan = useAppStore((state) => state.selectScan);

    const status = useScanStore((state) => state.status);
    const customPath = useScanStore((state) => state.customPath);
    const chooseFolder = useScanStore((state) => state.chooseFolder);
    const startScan = useScanStore((state) => state.startScan);
    const engineBusy = useEngine((s) => !!s.action);
    const updating = useDefinitions((state) => !!state.phase);
    const error = useScanStore((state) => state.error);

    return (
        <div className="space-y-6">
            {status === "idle" ? (
                <>
                    <div className="grid grid-cols-3 gap-4">
                        <ScanCard
                            icon={Zap}
                            title="Quick Scan"
                            description="Downloads, desktop, temporary files and startup folders."
                            selected={selectedScan === "quick"}
                            onClick={() => selectScan("quick")}
                        />

                        <ScanCard
                            icon={HardDrive}
                            title="Full Scan"
                            description="Inspect accessible files on fixed local drives."
                            selected={selectedScan === "full"}
                            onClick={() => selectScan("full")}
                        />

                        <ScanCard
                            icon={FolderSearch}
                            title="Custom Scan"
                            description="Choose a specific folder to inspect."
                            selected={selectedScan === "custom"}
                            onClick={() => selectScan("custom")}
                        />
                    </div>

                    <Panel>
                        <div className="flex items-center gap-4">
                            <ScanSearch size={32} className="text-accent" />

                            <div>
                                <h2 className="text-lg font-semibold capitalize">
                                    {selectedScan} Scan
                                </h2>

                                <p className="mt-1 text-sm text-muted">
                                    Check file hashes and run the engines enabled in Settings.
                                </p>
                            </div>
                        </div>

                        {ruleCount > 0 && <p className="text-sm text-amber-400">Active exclusions · {ruleCount} · Manage in Settings</p>}
                        {selectedScan === "custom" && (
                            <div className="mt-6 flex items-center gap-3">
                                <input
                                    readOnly
                                    value={customPath}
                                    placeholder="Select a folder..."
                                    className="min-w-0 flex-1 rounded-lg border border-border bg-background px-4 py-3 text-sm outline-none"
                                />

                                <button
                                    onClick={chooseFolder}
                                    className="flex items-center gap-2 rounded-lg bg-hover px-5 py-3 text-sm hover:text-accent"
                                >
                                    <FolderOpen size={18} />
                                    Browse
                                </button>
                            </div>
                        )}

                        <div className="mt-6 border-t border-border pt-6">
                            <PerformanceSelector />
                        </div>

                        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
                            <span className="text-xs text-amber-400">
                                {engineBusy ? "Waiting for the ClamAV engine…" : updating ? "Please wait for definitions to finish updating." : "Read-only scan. Review engine coverage in the results."}
                            </span>

                            {incremental && <button className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm hover:text-accent disabled:opacity-40"
                                disabled={engineBusy || updating || (selectedScan === "custom" && !customPath)}
                                title="Bypass the cache for this scan. Exclusions and size limits still apply."
                                onClick={() => startScan(selectedScan, undefined, true)}>Scan without cache</button>}
                            <button onClick={() => startScan(selectedScan)}
                                disabled={engineBusy || updating || (selectedScan === "custom" && !customPath)}
                                className="flex items-center gap-2 rounded-lg bg-accent px-6 py-3 text-sm font-semibold text-zinc-950 hover:bg-cyan-300"
                            >
                                <ScanSearch size={18} />
                                {incremental ? "Start incremental scan" : "Start Scan"}
                            </button>
                        </div>
                    </Panel>
                </>
            ) : (
                <ScanProgress />
            )}

            {error && (
                <div className="selectable rounded-lg border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-400">
                    {error}
                </div>
            )}
        </div>
    );
}