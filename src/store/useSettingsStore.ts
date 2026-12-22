// src/store/useSettingsStore.ts

import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { PerformanceMode } from "../types/scanner";

/* -------------------- TYPES -------------------- */

interface SettingsState {
    incremental: boolean;
    setIncremental: (enabled: boolean) => void;
    performance: PerformanceMode;
    maxFileSizeMb: number;
    enableClamAV: boolean;

    setPerformance: (performance: PerformanceMode) => void;
    setMaxFileSizeMb: (maxFileSizeMb: number) => void;
    setEnableClamAV: (enableClamAV: boolean) => void;
}

/* -------------------- SETTINGS STORE -------------------- */

const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            incremental: false,
            setIncremental: incremental => set({ incremental }),
            performance: "balanced",
            maxFileSizeMb: 100,
            enableClamAV: true,

            /* -------------------- PERFORMANCE -------------------- */

            setPerformance: (performance) => set({ performance }),

            /* -------------------- FILE SIZE -------------------- */

            setMaxFileSizeMb: (maxFileSizeMb) => set({
                maxFileSizeMb: Math.min(1024, Math.max(1, Math.round(maxFileSizeMb))),
            }),

            /* -------------------- CLAMAV -------------------- */

            setEnableClamAV: (enableClamAV) => set({ enableClamAV }),
        }),
        { name: "soap-settings" }
    )
);

export default useSettingsStore;