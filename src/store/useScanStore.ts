// src/store/useScanStore.ts

import { create } from "zustand";
import { Channel, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import useSettingsStore from "./useSettingsStore";

import type { ScanStatus, ScanType } from "../types/app";
import type { ScanProgress } from "../types/scanner";
import { INITIAL_PROGRESS } from "../types/scanner";

interface ScanState {
    status: ScanStatus;
    progress: ScanProgress;
    customPath: string;
    error: string | null;
    cancelling: boolean;
    controlling: boolean;
    activeScan: ScanType | null;
    startedAt: number | null;
    completedAt: number | null;

    chooseFolder: () => Promise<void>;
    startScan: (type: ScanType) => Promise<void>;
    pauseScan: () => Promise<void>;
    resumeScan: () => Promise<void>;
    cancelScan: () => Promise<void>;
    resetScan: () => void;
}

let scanId = 0;

const useScanStore = create<ScanState>((set, get) => ({
    status: "idle",
    progress: INITIAL_PROGRESS,
    customPath: "",
    error: null,
    cancelling: false,
    controlling: false,
    activeScan: null,
    startedAt: null,
    completedAt: null,

    /* -------------------- SELECT FOLDER -------------------- */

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

    /* -------------------- START SCAN -------------------- */

    startScan: async (type) => {
        const { status, customPath } = get();
        const { performance } = useSettingsStore.getState();

        if (status === "scanning" || status === "paused") return;

        if (type === "custom" && !customPath) {
            set({ error: "Select a folder before starting the scan." });
            return;
        }

        const id = ++scanId;

        set({
            status: "scanning",
            progress: { ...INITIAL_PROGRESS },
            activeScan: type,
            cancelling: false,
            controlling: false,
            startedAt: Date.now(),
            completedAt: null,
            error: null,
        });

        const channel = new Channel<ScanProgress>();

        channel.onmessage = (progress) => {
            const status = get().status;

            if (id !== scanId) return;

            if (status === "scanning" || status === "paused") {
                set({ progress });
            }
        };

        try {
            const result = await invoke<ScanProgress>("start_scan", {
                scanType: type,
                customPath: type === "custom" ? customPath : null,
                performance,
                onProgress: channel,
            });

            if (id !== scanId) return;

            set({
                progress: result,
                status: result.cancelled ? "cancelled" : "completed",
                cancelling: false,
                controlling: false,
                completedAt: Date.now(),
            });
        } catch (error) {
            if (id !== scanId) return;

            set({
                status: "failed",
                error: String(error),
                cancelling: false,
                controlling: false,
                completedAt: Date.now(),
            });
        }
    },

    /* -------------------- PAUSE SCAN -------------------- */

    pauseScan: async () => {
        const { status, controlling, cancelling } = get();

        if (status !== "scanning" || controlling || cancelling) return;

        const id = scanId;

        set({ controlling: true });

        try {
            const accepted = await invoke<boolean>("pause_scan");

            if (accepted && id === scanId && get().status === "scanning") {
                set({ status: "paused" });
            }
        } catch (error) {
            if (id === scanId) set({ error: String(error) });
        } finally {
            if (id === scanId) set({ controlling: false });
        }
    },

    /* -------------------- RESUME SCAN -------------------- */

    resumeScan: async () => {
        const { status, controlling, cancelling } = get();

        if (status !== "paused" || controlling || cancelling) return;

        const id = scanId;

        set({ controlling: true });

        try {
            const accepted = await invoke<boolean>("resume_scan");

            if (accepted && id === scanId && get().status === "paused") {
                set({ status: "scanning" });
            }
        } catch (error) {
            if (id === scanId) set({ error: String(error) });
        } finally {
            if (id === scanId) set({ controlling: false });
        }
    },

    /* -------------------- CANCEL SCAN -------------------- */

    cancelScan: async () => {
        const { status, cancelling } = get();

        if (!["scanning", "paused"].includes(status) || cancelling) return;

        const id = scanId;

        set({ cancelling: true });

        try {
            const accepted = await invoke<boolean>("cancel_scan");

            if (!accepted && id === scanId) {
                set({ cancelling: false });
            }
        } catch (error) {
            if (id === scanId) {
                set({ error: String(error), cancelling: false });
            }
        }
    },

    /* -------------------- RESET SCAN -------------------- */

    resetScan: () => {
        const { status } = get();

        if (status === "scanning" || status === "paused") return;

        scanId++;

        set({
            status: "idle",
            progress: { ...INITIAL_PROGRESS },
            activeScan: null,
            startedAt: null,
            completedAt: null,
            error: null,
            cancelling: false,
            controlling: false,
        });
    },
}));

export default useScanStore;