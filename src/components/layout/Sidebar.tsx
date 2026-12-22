// src/components/layout/Sidebar.tsx

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { navigateButtons } from "../../utils/navigationKeys";
import { NAVIGATION } from "../../constants/navigation";
import useAppStore from "../../store/useAppStore";

export default function Sidebar() {
    const activePage = useAppStore((state) => state.activePage);
    const collapsed = useAppStore((state) => state.sidebarCollapsed);
    const setActivePage = useAppStore((state) => state.setActivePage);
    const toggleSidebar = useAppStore((state) => state.toggleSidebar);

    return (
        <aside className={`flex shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200 ${collapsed ? "w-20" : "w-56"}`}>
            {import.meta.env.VITE_SOAP_SUITE !== "1" && <div className="flex h-20 items-center gap-3 px-6">
                <img src="/soap-dispenser.png" alt="" width={30} height={30} className="shrink-0 object-contain" draggable={false} />

                {!collapsed && (
                    <span className="text-2xl font-semibold tracking-tight">
                        Soap <span className="text-sm font-medium text-accent">Shield</span>
                    </span>
                )}
            </div>}

            <nav id="shield-nav" aria-label="Shield" data-axis="vertical" onKeyDown={navigateButtons} className="flex min-h-0 overflow-y-auto flex-1 flex-col gap-1.5 px-3 pt-5">
                {NAVIGATION.map(({ id, label, icon: Icon }) => {
                    const active = activePage === id;

                    return (
                        <button
                            key={id}
                            title={label}
                            aria-label={label}
                            aria-current={active ? "page" : undefined}
                            onClick={() => setActivePage(id)}
                            className={`flex h-11 shrink-0 items-center gap-3 rounded-lg px-4 text-sm font-medium ${
                                collapsed ? "justify-center" : ""
                            } ${
                                active
                                    ? "bg-accent/10 text-accent ring-1 ring-inset ring-accent/20"
                                    : "text-muted hover:bg-hover hover:text-heading"
                            }`}
                        >
                            <Icon size={19} className="shrink-0" />

                            {!collapsed && label}
                        </button>
                    );
                })}
            </nav>

            <div className="border-t border-border p-3">
                <button
                    aria-expanded={!collapsed}
                    aria-controls="shield-nav"
                    onClick={toggleSidebar}
                    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    className="flex h-11 w-full items-center gap-3 rounded-lg px-4 text-sm text-muted hover:bg-hover hover:text-heading"
                >
                    {collapsed ? (
                        <PanelLeftOpen size={19} />
                    ) : (
                        <>
                            <PanelLeftClose size={19} />
                            Collapse
                        </>
                    )}
                </button>
            </div>
        </aside>
    );
}