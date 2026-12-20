// src/pages/Dashboard.tsx

import { isScanActive } from "../utils/scanState";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Shield, Zap, HardDrive, FolderSearch, Files, Bug, Archive, Clock } from "lucide-react";
import Panel from "../components/ui/Panel";
import StatCard from "../components/dashboard/StatCard";
import ScanCard from "../components/dashboard/ScanCard";
import useAppStore from "../store/useAppStore";
import useScanStore from "../store/useScanStore";

function HashedFiles() {
    const hashed = useScanStore((state) => state.status === "idle" ? null : state.progress.detection.hashed);
    return <StatCard icon={Files} label="Files hashed" value={hashed?.toLocaleString() ?? "—"} />;
}

export default function Dashboard() {
    const selectScan = useAppStore((state) => state.selectScan);
    const status = useScanStore((state) => state.status);
    const [count, setCount] = useState("—");
    useEffect(() => {
        if (isScanActive(status)) return;
        let active = true;
        invoke<unknown[]>("list_quarantine").then(rows => {
            if (active) setCount(rows.length.toLocaleString());
        }).catch(() => { if (active) setCount("—"); });
        return () => { active = false; };
    }, [status]);
    const malwareCount = useScanStore((state) => state.progress.detection.malwareCount);

    return (
        <div className="space-y-7">
            <Panel className="relative overflow-hidden">
                <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-accent/5 blur-3xl" />

                <div className="relative flex items-center gap-7">
                    <div className="rounded-full border border-accent/20 bg-accent/5 p-6">
                        <Shield size={62} strokeWidth={1.4} className="text-accent" />
                    </div>

                    <div className="flex-1">
                        <p className="mb-2 text-xs font-semibold tracking-widest text-accent">
                            SYSTEM SECURITY
                        </p>

                        <h2 className="text-2xl font-semibold">{status === "scanning" ? "Scan in progress" : status === "paused" ? "Scan paused" : malwareCount > 0 ? "Findings to review" : "Ready to scan"}</h2>

                        <p className="mt-2 text-sm text-muted">
                            SHA-256 matching with optional ClamAV and YARA-X inspection.
                        </p>
                    </div>

                    <button onClick={() => selectScan("quick")}
                        className="flex items-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-zinc-950 hover:bg-cyan-300">
                        <Zap size={18} />
                        Quick Scan
                    </button>
                </div>
            </Panel>

            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <HashedFiles />
                <StatCard icon={Bug} label="Non-test matches" value={status === "idle" ? "—" : malwareCount.toLocaleString()} color="text-red-400" />
                <StatCard icon={Archive} label="Quarantined" value={count} color="text-amber-400" />
                <StatCard icon={Clock} label="Scan status" value={status} color="text-violet-400" />
            </div>

            <section>
                <h2 className="mb-4 text-lg font-semibold">Scan options</h2>

                <div className="grid grid-cols-3 gap-4">
                    <ScanCard
                        icon={Zap}
                        title="Quick Scan"
                        description="Check common locations where malware is frequently found."
                        onClick={() => selectScan("quick")}
                    />

                    <ScanCard
                        icon={HardDrive}
                        title="Full Scan"
                        description="Inspect accessible files across your computer's drives."
                        onClick={() => selectScan("full")}
                    />

                    <ScanCard
                        icon={FolderSearch}
                        title="Custom Scan"
                        description="Choose specific files and folders to inspect."
                        onClick={() => selectScan("custom")}
                    />
                </div>
            </section>
        </div>
    );
}