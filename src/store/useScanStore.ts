// src/store/useScanStore.ts

import { create } from "zustand";
import { Channel, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import type { ScanStatus, ScanType } from "../types/app";
import type { ScanProgress } from "../types/scanner";
import { INITIAL_PROGRESS } from "../types/scanner";

interface ScanState {
    status: ScanStatus;
    progress: ScanProgress;
    customPath: string;
    error: string | null;
    cancelling: boolean;
    activeScan: ScanType | null;
    chooseFolder: () => Promise<void>;
    startScan: (type: ScanType) => Promise<void>;
    cancelScan: () => Promise<void>;
    resetScan: () => void;
}

const useScanStore = create<ScanState>((set, get) => ({
    status: "idle",
    progress: INITIAL_PROGRESS,
    customPath: "",
    error: null,
    cancelling: false,
    activeScan: null,

    chooseFolder: async () => {
        try {
            const selected = await open({
                directory: true,
                multiple: false,
                title: "Select a folder to scan",
            });

            if (selected) {
                set({ customPath: selected, error: null });
            }
        } catch (error) {
            set({ error: String(error) });
        }
    },

    startScan: async (type) => {
        const { status, customPath } = get();

        if (status === "scanning") return;

        if (type === "custom" && !customPath) {
            set({ error: "Select a folder before starting the scan." });
            return;
        }

        set({
            status: "scanning",
            progress: { ...INITIAL_PROGRESS },
            activeScan: type,
            cancelling: false,
            error: null,
        });

        const channel = new Channel<ScanProgress>();
        let active = true;

        channel.onmessage = (progress) => {
            if (active) set({ progress });
        };

        try {
            const result = await invoke<ScanProgress>("start_scan", {
                scanType: type,
                customPath: type === "custom" ? customPath : null,
                onProgress: channel,
            });

            active = false;

            set({
                progress: result,
                status: result.cancelled ? "cancelled" : "completed",
                cancelling: false,
            });
        } catch (error) {
            active = false;

            set({
                status: "failed",
                error: String(error),
                cancelling: false,
            });
        }
    },

    cancelScan: async () => {
        if (get().status !== "scanning" || get().cancelling) return;

        set({ cancelling: true });

        try {
            const accepted = await invoke<boolean>("cancel_scan");

            if (!accepted) {
                set({ cancelling: false });
            }
        } catch (error) {
            set({
                error: String(error),
                cancelling: false,
            });
        }
    },

    resetScan: () => {
        if (get().status === "scanning") return;

        set({
            status: "idle",
            progress: { ...INITIAL_PROGRESS },
            activeScan: null,
            error: null,
            cancelling: false,
        });
    },
}));

export default useScanStore;