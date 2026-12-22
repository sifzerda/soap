// src/store/useAppStore.ts

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Page, ScanType } from "../types/app";

type Group = "General" | "Scanning" | "Detection" | "Spritz" | "About";
interface AppState {
    settingsGroup: Group;
    openSettings: (group: Group) => void;
    activePage: Page;
    sidebarCollapsed: boolean;
    selectedScan: ScanType;
    setActivePage: (page: Page) => void;
    toggleSidebar: () => void;
    selectScan: (type: ScanType) => void;
}

const useAppStore = create<AppState>()(
    persist(
        (set) => ({
            activePage: "dashboard",
            settingsGroup: "General",
            openSettings: settingsGroup => set({activePage:"settings",settingsGroup}),
            sidebarCollapsed: false,
            selectedScan: "quick",

            setActivePage: (activePage) => set({ activePage, settingsGroup:"General" }),

            toggleSidebar: () => set((state) => ({
                sidebarCollapsed: !state.sidebarCollapsed,
            })),

            selectScan: (selectedScan) => set({
                selectedScan,
                activePage: "scan",
            }),
        }),
        {
            name: "soap-preferences",

            partialize: (state) => ({
                sidebarCollapsed: state.sidebarCollapsed,
            }),
        }
    )
);

export default useAppStore;