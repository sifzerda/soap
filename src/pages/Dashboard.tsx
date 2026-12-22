// src/pages/Dashboard.tsx

import { isScanActive } from "../utils/scanState";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ScanLine, ArrowUpRight, Zap, HardDrive, FolderSearch, Files, Bug, Archive, TriangleAlert } from "lucide-react";
import { dashboardState } from "../utils/dashboard";
import StatCard from "../components/dashboard/StatCard";
import ScanCard from "../components/dashboard/ScanCard";
import useAppStore from "../store/useAppStore";
import Welcome from "../components/ui/Welcome";
import Overview from "../components/dashboard/Overview";
import Confirm from "../components/ui/Confirm";
import type { ScanType, ScanStatus } from "../types/app";
import useScanStore from "../store/useScanStore";

function HashedFiles() {
    const hashed = useScanStore((state) => state.status === "idle" ? null : state.progress.detection.hashed);
    return <StatCard icon={Files} label="Files hashed" value={hashed?.toLocaleString() ?? "—"} />;
}

function MatchesCard() {
    const count = useScanStore(s => s.status === "idle" ? null : s.progress.detection.malwareCount);
    return <StatCard icon={Bug} label="Non-test matches" value={count?.toLocaleString() ?? "—"} color="text-red-400" />;
}

function ErrorsCard() {
    const count = useScanStore(s => s.status === "idle" ? null : s.progress.errors);
    return <StatCard icon={TriangleAlert} label="Scan errors" value={count?.toLocaleString() ?? "—"} color="text-violet-400" />;
}

function QuarantineCard({ status }: { status: ScanStatus }) {
    const [count, setCount] = useState("—");
    useEffect(() => {
        if (isScanActive(status)) return;
        let current = true;
        invoke<unknown[]>("list_quarantine").then(rows => {
            if (current) setCount(rows.length.toLocaleString());
        }).catch(() => { if (current) setCount("—"); });
        return () => { current = false; };
    }, [status]);
    return <StatCard icon={Archive} label="Quarantined" value={count} color="text-amber-400" />;
}

function ScanBanner({ status }: { status: ScanStatus }) {
    const errors = useScanStore(s => s.progress.errors);
    const tests = useScanStore(s => s.progress.detection.testCount);
    const matches = useScanStore(s => s.status === "completed" ? s.progress.detection.malwareCount : 0);
    const [title, action, tone] = dashboardState(status, matches + tests, errors);
    const { selectScan, setActivePage: go } = useAppStore.getState();
    return (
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
    );
}

export default function Dashboard() {
    const [pending, ask] = useState<{type: ScanType; started:number|null}|null>(null);
    const selectScan = useAppStore((state) => state.selectScan);
    const status = useScanStore((state) => state.status);
    const go = useAppStore(s => s.setActivePage);
    const active = isScanActive(status);
    function choose(type: ScanType, confirmed=false) {
        const scan = useScanStore.getState();
        if (isScanActive(scan.status)) return go("scan");
        if (scan.status !== "idle") {
            if (scan.error && !confirmed) return ask({type,started:scan.startedAt});
            scan.resetScan();
        }
        selectScan(type);
    }
    return (
        <div className="space-y-5">
            {pending && <Confirm cancel={()=>ask(null)} accept={()=>{
                ask(null);
                if (useScanStore.getState().startedAt===pending.started) choose(pending.type,true);
            }}/>}
            {!active && <Welcome edition={import.meta.env.VITE_SOAP_SUITE==="1" ? "combined" : "shield"}/>}
            <ScanBanner status={status} />
            <Overview />
            <div className="dashboard-stats">
                <HashedFiles />
                <MatchesCard />
                <QuarantineCard status={status} />
                <ErrorsCard />
            </div>

            {active ? <p className="text-sm text-muted">Finish or cancel the current scan to choose another.</p> : <section>
                <h2 className="mb-4 text-lg font-semibold">Scan options</h2>

                <div className="grid gap-4 md:grid-cols-3">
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