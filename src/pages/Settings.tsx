// src/pages/Settings.tsx

import { useMemo, useState, type ReactNode } from "react";
import { version } from "../../src-tauri/tauri.conf.json";
import { navigateButtons } from "../utils/navigationKeys";
import { matchesSetting } from "../utils/dashboard";
import Preferences from "../components/settings/Preferences";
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

    const initialGroup = useAppStore(s=>s.settingsGroup);
    const [group, change] = useState<string>(initialGroup);
    const [query, search] = useState("");
    const combined=import.meta.env.VITE_SOAP_SUITE==="1";
    const items = useMemo(() => [
        { group:"General", terms:"display accessibility motion reduced size scale rows results groups", content:<Preferences edition={combined?"combined":"shield"}/> },
        ...(combined ? [
            { group:"Spritz", terms:"cleanup defaults file age days browser caches developer logs", content:<Preferences cleanup edition="combined"/> },
            { group:"Spritz", terms:"cleanup exclusions folders extensions files", content:<ExclusionSettings cleanup/> }
        ] : []),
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
        { group: "About", terms: "soap application updates version download", content: <UpdateSettings /> },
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
    ], [collapsed, toggleSidebar, combined]);
    const visible = (item: typeof items[number]) => query.trim()
        ? matchesSetting(query, item.group + " " + item.terms) : group === item.group;
    const shown = items.map(visible);
    return <div className="space-y-4">
        <div className="settings-bar">
            <div className="flex flex-wrap gap-1" role="group" onKeyDown={navigateButtons} aria-label="Settings categories">
                {["General", "Scanning", "Detection", ...(combined?["Spritz"]:[]), "About"].map(name =>
                    <button key={name} aria-pressed={!query.trim() && group === name}
                        onClick={() => { change(name); search(""); }}>{name}</button>)}
            </div>
            <input type="search" aria-label="Search settings" placeholder="Search settings"
                value={query} onChange={e => search(e.target.value)}
                onKeyDown={e => { if (e.key === "Escape") search(""); }} />
        </div>
        {!shown.includes(true) && <div className="rounded-lg border border-border p-5">
            <p role="status">No settings match your search.</p>
            <button className="mt-2 text-accent" onClick={()=>search("")}>Clear search</button>
        </div>}
        {items.map((item, i) => <Section key={item.terms} active={shown[i]}>{item.content}</Section>)}
    </div>;
}

// Defer native queries until first use. Keep visited panels mounted for unsaved drafts.
function Section({ active, children }: { active: boolean; children: ReactNode }) {
    const [visited, setVisited] = useState(active);
    if (active && !visited) setVisited(true);
    return visited || active ? <div hidden={!active}>{children}</div> : null;
}
