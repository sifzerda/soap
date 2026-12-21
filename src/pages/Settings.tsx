// src/pages/Settings.tsx

import { useState } from "react";
import { version } from "../../src-tauri/tauri.conf.json";
import { matchesSetting } from "../utils/dashboard";
import NotificationSettings from "../components/settings/NotificationSettings";
import UpdateSettings from "../components/settings/UpdateSettings";
import CacheSettings from "../components/settings/CacheSettings";
import ExclusionSettings from "../components/settings/ExclusionSettings";
import BackgroundSettings from "../components/settings/BackgroundSettings";
import ExplorerSettings from "../components/settings/ExplorerSettings";
import ScheduleSettings from "../components/settings/ScheduleSettings";
import YaraSettings from "../components/settings/YaraSettings";
import ClamSetup from "../components/settings/ClamSetup";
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

    const [group, change] = useState("General");
    const [query, search] = useState("");
    const items = [
        { group: "General", terms: "appearance compact sidebar navigation", content: <Panel>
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
            </Panel> },
        { group: "General", terms: "background startup tray close windows", content: <BackgroundSettings /> },
        { group: "General", terms: "notifications alerts windows", content: <NotificationSettings /> },
        { group: "General", terms: "explorer context menu right click", content: <ExplorerSettings /> },
        { group: "Scanning", terms: "scanner performance speed cpu memory workers limit size", content: <Panel>
                <h2 className="mb-2 text-lg font-semibold">Scanner</h2>
                <p className="mb-6 text-sm text-muted">Configure resource usage for future scans.</p>

                <PerformanceSelector />
                <div className="mt-6 border-t border-border pt-6">
                    <ScanLimitSelector />
                </div>
            </Panel> },
        { group: "Scanning", terms: "incremental cache reuse", content: <CacheSettings /> },
        { group: "Scanning", terms: "exclusions folders extensions files", content: <ExclusionSettings /> },
        { group: "Scanning", terms: "schedule automatic daily weekly monthly", content: <ScheduleSettings /> },
        { group: "Detection", terms: "clamav installation setup repair archive limits", content: <ClamSetup /> },
        { group: "Detection", terms: "clamav settings engine startup idle", content: <ClamAVSettings /> },
        { group: "Detection", terms: "clamav definition updates signatures databases freshclam", content: <DefinitionSettings /> },
        { group: "Detection", terms: "yara rules signatures", content: <YaraSettings /> },
        { group: "About", terms: "soap application updates version download", content: import.meta.env.VITE_SOAP_SUITE === "1" ? <Panel>Update both modules together using Soap Setup.</Panel> : <UpdateSettings /> },
        { group: "About", terms: "soap version about credits", content: <Panel>
                <div className="flex items-center gap-4">
                    <img src="/soap-dispenser.png" alt="" width={36} height={36} className="shrink-0 object-contain" draggable={false} />

                    <div>
                        <h2 className="text-lg font-semibold">{import.meta.env.VITE_SOAP_SUITE === "1" ? "Soap" : "Soap Shield"}</h2>

                        <p className="text-sm text-muted">
                            Version {version}
                        </p>
                    </div>
                </div>

                <div className="mt-6 space-y-3 border-t border-border pt-5 text-sm text-muted">
                    <p>Windows Antivirus & Malware Scanner</p>
                    <p>Built with Tauri, Rust, React and TypeScript</p>
                    <p>© 2026 sifzerda</p>
                </div>
            </Panel> },
    ];
    const visible = (item: typeof items[number]) => query.trim()
        ? matchesSetting(query, item.group + " " + item.terms) : group === item.group;
    return <div className="space-y-4">
        <div className="settings-bar">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Settings categories">
                {["General", "Scanning", "Detection", "About"].map(name =>
                    <button key={name} aria-pressed={!query.trim() && group === name}
                        onClick={() => { change(name); search(""); }}>{name}</button>)}
            </div>
            <input type="search" aria-label="Search settings" placeholder="Search settings"
                value={query} onChange={e => search(e.target.value)}
                onKeyDown={e => { if (e.key === "Escape") search(""); }} />
        </div>
        {!items.some(visible) && <p role="status" className="text-muted">No matching settings. Try “scan” or “updates”.</p>}
        {items.map(item => <div key={item.terms} hidden={!visible(item)}>{item.content}</div>)}
    </div>;
}
