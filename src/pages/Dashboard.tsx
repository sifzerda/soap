// src/pages/Dashboard.tsx

import { isScanActive } from "../utils/scanState";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ScanLine, ArrowUpRight, Zap, HardDrive, FolderSearch, Files, Bug, Archive, TriangleAlert } from "lucide-react";
import { dashboardState } from "../utils/dashboard";
import StatCard from "../components/dashboard/StatCard";
import ScanCard from "../components/dashboard/ScanCard";
import useAppStore from "../store/useAppStore";
import useClamAVStore from "../store/useClamAVStore";
import useScanStore from "../store/useScanStore";

function HashedFiles() {
    const hashed = useScanStore((state) => state.status === "idle" ? null : state.progress.detection.hashed);
    return <StatCard icon={Files} label="Files hashed" value={hashed?.toLocaleString() ?? "—"} />;
}

export default function Dashboard() {
    const needsSetup = useClamAVStore(s => !!s.status && !s.status.installed && !s.status.running && !s.status.starting);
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

    const go = useAppStore(s => s.setActivePage);
    const errors = useScanStore(s => s.progress.errors);
    const tests = useScanStore(s => s.progress.detection.testCount);
    const [title, action, tone] = dashboardState(status, malwareCount + tests, errors);
    const active = isScanActive(status);
    function choose(type: Parameters<typeof selectScan>[0]) {
        const scan = useScanStore.getState();
        if (isScanActive(scan.status)) return go("scan");
        if (scan.status !== "idle") {
            if (scan.error && !window.confirm("Clear the current scan details and prepare another scan? Unsaved results may be lost.")) return;
            scan.resetScan();
        }
        selectScan(type);
    }
    return (
        <div className="space-y-5">
            {needsSetup && !active && <div className="rounded-xl border border-border bg-background p-4 text-sm">
                ClamAV is missing from the expected location. Open Settings → Detection to finish setup.
                <button className="ml-3 text-accent" onClick={() => go("settings")}>Open settings</button>
            </div>}
            <section className="scan-banner" data-tone={tone}>
                <div className="scan-emblem" aria-hidden="true"><ScanLine size={40} strokeWidth={1.5} /></div>
                <div className="flex-1">
                    <p className="mb-1 text-xs font-semibold tracking-widest text-accent">ON-DEMAND SCANNER</p>
                    <h2 className="text-2xl font-semibold tracking-tight" role="status">{title}</h2>
                    <p className="mt-1 text-sm text-muted">{status === "idle" ? "Choose a scan to check your files." :
                        tests.toLocaleString() + " test matches · " + errors.toLocaleString() + " errors"}</p>
                </div>
                <button onClick={() => status === "idle" ? selectScan("quick") : go("scan")}
                    className="flex items-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-cyan-200">
                    {action}<ArrowUpRight size={17} />
                </button>
            </section>
            <div className="dashboard-stats">
                <HashedFiles />
                <StatCard icon={Bug} label="Non-test matches" value={status === "idle" ? "—" : malwareCount.toLocaleString()} color="text-red-400" />
                <StatCard icon={Archive} label="Quarantined" value={count} color="text-amber-400" />
                <StatCard icon={TriangleAlert} label="Scan errors" value={status === "idle" ? "—" : errors.toLocaleString()} color="text-violet-400" />
            </div>

            {active ? <p className="text-sm text-muted">Finish or cancel the current scan to choose another.</p> : <section>
                <h2 className="mb-4 text-lg font-semibold">Scan options</h2>

                <div className="grid grid-cols-3 gap-4">
                    <ScanCard
                        icon={Zap}
                        title="Quick Scan"
                        description="Check common malware locations."
                        onClick={() => choose("quick")}
                    />

                    <ScanCard
                        icon={HardDrive}
                        title="Full Scan"
                        description="Check accessible files across your drives."
                        onClick={() => choose("full")}
                    />

                    <ScanCard
                        icon={FolderSearch}
                        title="Custom Scan"
                        description="Select a folder and its subfolders."
                        onClick={() => choose("custom")}
                    />
                </div>
            </section>}
            <div className="flex gap-6 text-sm font-medium text-accent">
                <button onClick={() => go("history")}>Scan history →</button>
                <button onClick={() => go("quarantine")}>Open quarantine →</button>
            </div>
        </div>
    );
}