// src/pages/Settings.tsx

import ExclusionSettings from "../components/settings/ExclusionSettings";
import BackgroundSettings from "../components/settings/BackgroundSettings";
import ExplorerSettings from "../components/settings/ExplorerSettings";
import ScheduleSettings from "../components/settings/ScheduleSettings";
import YaraSettings from "../components/settings/YaraSettings";
import DefinitionSettings from "../components/settings/DefinitionSettings";
import { PanelLeft } from "lucide-react";
import Panel from "../components/ui/Panel";
import PerformanceSelector from "../components/scanner/PerformanceSelector";
import useAppStore from "../store/useAppStore";
import ClamAVSettings from "../components/settings/ClamAVSettings";
import ScanLimitSelector from "../components/scanner/ScanLimitSelector";

export default function Settings() {
    const collapsed = useAppStore((state) => state.sidebarCollapsed);
    const toggleSidebar = useAppStore((state) => state.toggleSidebar);

    return (
        <div className="space-y-6">
            <BackgroundSettings />
            <ScheduleSettings />
            <ExclusionSettings />
            <ExplorerSettings />
            <DefinitionSettings />
            <ClamAVSettings />
            <YaraSettings />
            <Panel>
                <h2 className="mb-2 text-lg font-semibold">Scanner</h2>
                <p className="mb-6 text-sm text-muted">Configure resource usage for future scans.</p>

                <PerformanceSelector />
                <div className="mt-6 border-t border-border pt-6">
                    <ScanLimitSelector />
                </div>
            </Panel>
            <Panel>
                <h2 className="mb-6 text-lg font-semibold">Appearance</h2>

                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <PanelLeft size={22} className="text-accent" />

                        <div>
                            <h3 className="text-sm font-medium">Compact sidebar</h3>
                            <p className="mt-1 text-xs text-muted">Display navigation icons without labels.</p>

                        </div>
                    </div>

                    <button
                        role="switch"
                        aria-label="Compact sidebar"
                        aria-checked={collapsed}
                        onClick={toggleSidebar}
                        className={`relative h-6 w-11 rounded-full ${collapsed ? "bg-accent" : "bg-zinc-700"}`}
                    >
                        <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${collapsed ? "left-6" : "left-1"}`} />
                    </button>
                </div>
            </Panel>

            <Panel>
                <div className="flex items-center gap-4">
                    <img src="/soap-dispenser.png" alt="" width={36} height={36} className="shrink-0 object-contain" draggable={false} />

                    <div>
                        <h2 className="text-lg font-semibold">Soap</h2>

                        <p className="text-sm text-muted">
                            Version 0.1.0
                        </p>
                    </div>
                </div>

                <div className="mt-6 space-y-3 border-t border-border pt-5 text-sm text-muted">
                    <p>Windows Antivirus & Malware Scanner</p>
                    <p>Built with Tauri, Rust, React and TypeScript</p>
                    <p>© 2026 sifzerda</p>
                </div>
            </Panel>
        </div>
    );
}