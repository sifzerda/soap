import { initialiseBackground } from "./store/background";
import { initialiseExplorer } from "./store/explorer";
import { initialiseSchedules } from "./store/useSchedules";
import { scheduleDefinitions } from "./store/useDefinitions";
import { useEffect } from "react";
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

    return (
        <div className="flex h-screen w-screen overflow-hidden bg-background text-heading">
            <Sidebar />

            <div className="flex min-w-0 flex-1 flex-col">
                <Header />

                <main key={activePage} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                    <ActivePage />
                </main>

                <StatusBar />
            </div>
        </div>
    );
}