// src/pages/Scan.tsx

import { Zap, HardDrive, FolderSearch, ScanSearch } from "lucide-react";
import ScanCard from "../components/dashboard/ScanCard";
import Panel from "../components/ui/Panel";
import useAppStore from "../store/useAppStore";

export default function Scan() {
    const selectedScan = useAppStore((state) => state.selectedScan);
    const selectScan = useAppStore((state) => state.selectScan);

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-3 gap-4">
                <ScanCard
                    icon={Zap}
                    title="Quick Scan"
                    description="Scan common malware locations."
                    selected={selectedScan === "quick"}
                    onClick={() => selectScan("quick")}
                />

                <ScanCard
                    icon={HardDrive}
                    title="Full Scan"
                    description="Scan all accessible drives."
                    selected={selectedScan === "full"}
                    onClick={() => selectScan("full")}
                />

                <ScanCard
                    icon={FolderSearch}
                    title="Custom Scan"
                    description="Select individual files or folders."
                    selected={selectedScan === "custom"}
                    onClick={() => selectScan("custom")}
                />
            </div>

            <Panel className="flex flex-col items-center justify-center py-14">
                <ScanSearch size={56} strokeWidth={1.3} className="mb-5 text-accent" />

                <h2 className="text-xl font-semibold capitalize">
                    {selectedScan} Scan
                </h2>

                <p className="mt-2 text-sm text-muted">
                    Scanning functionality is under development.
                </p>

                <button
                    disabled
                    className="mt-6 rounded-lg bg-accent px-8 py-3 text-sm font-semibold text-zinc-950"
                >
                    Start Scan
                </button>
            </Panel>
        </div>
    );
}