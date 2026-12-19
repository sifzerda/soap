import useYaraStore from "./useYaraStore";
import useEngine from "./useEngine";
import useClamAVStore from "./useClamAVStore";
// src/store/useScanStore.ts

import { create } from "zustand";
import { Channel, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import useSettingsStore from "./useSettingsStore";

import type { ScanStatus, ScanType } from "../types/app";
import type { ScanProgress, ScanResult } from "../types/scanner";
import { INITIAL_PROGRESS } from "../types/scanner";

/* -------------------- TYPES -------------------- */

interface ScanState {
    status: ScanStatus;
    progress: ScanProgress;
    customPath: string;
    error: string | null;
    cancelling: boolean;
    controlling: boolean;
    activeScan: ScanType | null;
    explorerPath: string | null;
    startedAt: number | null;
    completedAt: number | null;

    chooseFolder: () => Promise<void>;
    startScan: (type: ScanType, schedule?: { path: string; explorer?: boolean }) => Promise<void>;
    pauseScan: () => Promise<void>;
    resumeScan: () => Promise<void>;
    cancelScan: () => Promise<void>;
    resetScan: () => void;
}

/* -------------------- SCAN IDENTIFIER -------------------- */

let scanId = 0;

/* -------------------- SCANNER STORE -------------------- */

const useScanStore = create<ScanState>((set, get) => ({
    status: "idle",
    progress: INITIAL_PROGRESS,
    customPath: "",
    error: null,
    cancelling: false,
    controlling: false,
    activeScan: null, explorerPath: null,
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

    startScan: async (type, schedule) => {
        const { status } = get();
        const customPath = schedule ? schedule.path : get().customPath;
        const { performance, maxFileSizeMb, enableClamAV } = useSettingsStore.getState();
        const yara = useYaraStore.getState();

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
            explorerPath: schedule?.explorer ? customPath : null,
            cancelling: false,
            controlling: false,
            startedAt: Date.now(),
            completedAt: null,
            error: null,
        });

        /* -------------------- LIVE PROGRESS -------------------- */

        const channel = new Channel<ScanProgress>();

        channel.onmessage = (progress) => {
            if (id !== scanId) return;

            const { status } = get();

            if (status === "scanning" || status === "paused") {
                set({ progress });
            }
        };

        /* -------------------- EXECUTE SCAN -------------------- */

        try {
            const result = await invoke<ScanResult>("start_scan", {
                scanType: type,
                scheduled: !!schedule && !schedule.explorer,
                explorer: !!schedule?.explorer,
                customPath: type === "custom" ? customPath : null,
                performance,
                maxFileSizeMb,
                enableClamav: enableClamAV,
                autoStart: useEngine.getState().mode !== "manual",
                yaraSource: yara.enabled ? (yara.custom ? yara.source : "") : null,
                onProgress: channel,
            });

            if (id !== scanId) return;

            void useClamAVStore.getState().refreshStatus();
            /* -------------------- SCAN COMPLETED -------------------- */

            set({
                progress: result.progress,
                status: result.progress.cancelled ? "cancelled" : "completed",
                cancelling: false,
                controlling: false,
                completedAt: Date.now(),
                error: result.historyError
                    ? `Scan finished, but history could not be saved. ${result.historyError}`
                    : null,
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
                set({
                    error: String(error),
                    cancelling: false,
                });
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
            activeScan: null, explorerPath: null,
            startedAt: null,
            completedAt: null,
            error: null,
            cancelling: false,
            controlling: false,
        });
    },
}));

export default useScanStore;