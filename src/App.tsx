import ModuleBadge from "./components/ui/ModuleBadge";
import SkipContent from "./components/ui/SkipContent";
import { navigateButtons } from "./utils/navigationKeys";
import { scheduleUpdates, useUpdate } from "./components/settings/UpdateSettings";
import { initialiseBackground } from "./store/background";
import { initialiseExplorer } from "./store/explorer";
import { initialiseSchedules } from "./store/useSchedules";
import { scheduleDefinitions } from "./store/useDefinitions";
import { useEffect, useState, lazy, Suspense } from "react";
import { initialiseEngine } from "./store/useEngine";
// src/App.tsx

import type { ComponentType } from "react";
import type { Page } from "./types/app";

import Sidebar from "./components/layout/Sidebar";
import Header from "./components/layout/Header";
import StatusBar from "./components/layout/StatusBar";

import type { Destination } from "./utils/spritzNavigation";
import { OpenSpritz } from "./components/dashboard/Overview";
import Dashboard from "./pages/Dashboard";
const Scan = lazy(() => import("./pages/Scan"));
const Adware = lazy(() => import("./pages/Adware"));
const Detections = lazy(() => import("./pages/Detections"));
const Quarantine = lazy(() => import("./pages/Quarantine"));
const History = lazy(() => import("./pages/History"));
const Settings = lazy(() => import("./pages/Settings"));

import useAppStore from "./store/useAppStore";

import "./App.css";

const Tools = import.meta.env.VITE_SOAP_SUITE === "1" ? lazy(() => import("../spritz/Spritz")) : null;

const PAGES: Record<Page, ComponentType> = {
    dashboard: Dashboard,
    scan: Scan,
    detections: Detections,
    adware: Adware,
    quarantine: Quarantine,
    history: History,
    settings: Settings,
};

export default function App() {
    useEffect(scheduleUpdates, []);
    useEffect(initialiseEngine, []);
    useEffect(scheduleDefinitions, []);
    useEffect(initialiseSchedules, []);
    useEffect(initialiseExplorer, []);
    useEffect(initialiseBackground, []);
    const activePage = useAppStore((state) => state.activePage);
    const ActivePage = PAGES[activePage];
    const [destination, setDestination] = useState<Destination>("Cleanup");
    const [tools, selectTools] = useState(false);
    const updating = useUpdate(s => s.installing);
    const available = useUpdate(s => s.release?.[0]);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!Tools) return;
        const back = () => { if (!busy) selectTools(false); };
        window.addEventListener("soap-show-shield", back);
        return () => window.removeEventListener("soap-show-shield", back);
    }, [busy]);

    return (
        <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-heading">
            <SkipContent />
            {available && !tools && activePage !== "settings" && <div role="status" className="bg-panel px-5 py-2 text-sm">
                Soap {available} is available. <button className="underline" onClick={()=>useAppStore.getState().openSettings("About")}>Review in Settings</button>
            </div>}
            {Tools && <nav onKeyDown={navigateButtons} aria-label="Soap modules" className="flex flex-wrap shrink-0 items-center gap-2 border-b border-border bg-sidebar px-5 py-2">
                <img src="/soap-dispenser.png" alt="" width={22} height={22} />
                <strong className="mr-5 text-lg">Soap</strong>
                {["Shield","Spritz"].map((name,i) => <button key={name} disabled={busy || updating} aria-pressed={tools === Boolean(i)}
                    onClick={() => {setDestination("Cleanup");selectTools(Boolean(i));}}
                    className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm text-muted hover:bg-hover aria-pressed:bg-accent/10 aria-pressed:text-accent">
                    <ModuleBadge spritz={name === "Spritz"} size={24} />
                    {name}
                </button>)}
            </nav>}
            {Tools && tools ? <Suspense fallback={<main id="soap-content" tabIndex={-1} className="p-6"><p role="status">Opening Spritz…</p></main>}>
                <Tools embedded busy={busy} initial={destination} onBusy={setBusy} onSettings={()=>{
                    if (busy || updating) return;
                    useAppStore.getState().openSettings("Spritz");
                    selectTools(false);
                }}/>
            </Suspense> : <div className="flex min-h-0 flex-1">
            <Sidebar />

            <div className="flex min-w-0 flex-1 flex-col">
                <Header />

                <main id="soap-content" aria-labelledby="shield-title" tabIndex={-1} key={activePage} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                    <Suspense fallback={<p role="status">Opening page…</p>}>
                        <OpenSpritz.Provider value={Tools ? (name) => {
                            if (busy || updating) return;
                            setDestination(name);
                            selectTools(true);
                        } : null}>
                            <ActivePage />
                        </OpenSpritz.Provider>
                    </Suspense>
                </main>

                <StatusBar />
            </div>
            </div>}
        </div>
    );
}