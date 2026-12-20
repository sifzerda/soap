// src/store/useAppStore.ts

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Page, ScanType } from "../types/app";

interface AppState {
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
            sidebarCollapsed: false,
            selectedScan: "quick",

            setActivePage: (activePage) => set({ activePage }),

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