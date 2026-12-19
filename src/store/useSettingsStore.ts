// src/store/useSettingsStore.ts

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { PerformanceMode } from "../types/scanner";

interface SettingsState {
    performance: PerformanceMode;
    setPerformance: (performance: PerformanceMode) => void;
}

const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            performance: "balanced",

            setPerformance: (performance) => set({ performance }),
        }),
        {
            name: "soap-settings",
        }
    )
);

export default useSettingsStore;