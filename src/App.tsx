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

import Dashboard from "./pages/Dashboard";
import Scan from "./pages/Scan";
import Detections from "./pages/Detections";
import Quarantine from "./pages/Quarantine";
import History from "./pages/History";
import Settings from "./pages/Settings";

import useAppStore from "./store/useAppStore";

import "./App.css";

const Tools = import.meta.env.VITE_SOAP_SUITE === "1" ? lazy(() => import("../spritz/Spritz")) : null;

const PAGES: Record<Page, ComponentType> = {
    dashboard: Dashboard,
    scan: Scan,
    detections: Detections,
    quarantine: Quarantine,
    history: History,
    settings: Settings,
};

export default function App() {
    useEffect(initialiseEngine, []);
    useEffect(scheduleDefinitions, []);
    useEffect(initialiseSchedules, []);
    useEffect(initialiseExplorer, []);
    useEffect(initialiseBackground, []);
    const activePage = useAppStore((state) => state.activePage);
    const ActivePage = PAGES[activePage];
    const [tools, selectTools] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!Tools) return;
        const back = () => { if (!busy) selectTools(false); };
        window.addEventListener("soap-show-shield", back);
        return () => window.removeEventListener("soap-show-shield", back);
    }, [busy]);

    return (
        <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-heading">
            {Tools && <nav aria-label="Soap modules" className="flex shrink-0 items-center gap-2 border-b border-border bg-sidebar px-5 py-2">
                <img src="/soap-dispenser.png" alt="" width={22} height={22} />
                <strong className="mr-5 text-lg">Soap</strong>
                {["Shield","Spritz"].map((name,i) => <button key={name} disabled={busy} aria-pressed={tools === Boolean(i)}
                    onClick={() => selectTools(Boolean(i))}
                    className="rounded-lg px-4 py-2 text-sm text-muted hover:bg-hover aria-pressed:bg-accent/10 aria-pressed:text-accent">{name}</button>)}
            </nav>}
            {Tools && tools ? <Suspense fallback={<p className="p-6">Opening Spritz…</p>}>
                <Tools embedded onBusy={setBusy} />
            </Suspense> : <div className="flex min-h-0 flex-1">
            <Sidebar />

            <div className="flex min-w-0 flex-1 flex-col">
                <Header />

                <main key={activePage} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                    <ActivePage />
                </main>

                <StatusBar />
            </div>
            </div>}
        </div>
    );
}