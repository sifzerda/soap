import { tracked } from "../utils/interruption";
import { notify, useNotifications } from "./notifications";
import { scanNotice } from "../utils/notifications";
import { isScanActive, scanOrigin } from "../utils/scanState";
import useYaraStore from "./useYaraStore";
import useEngine from "./useEngine";
import useClamAVStore from "./useClamAVStore";
// src/store/useScanStore.ts

import { create } from "zustand";
import { Channel, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

import { useCachedResults } from "../utils/scanCache";
import useExclusions from "./useExclusions";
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
    startScan: (type: ScanType, schedule?: { path: string; explorer?: boolean }, forceFresh?: boolean) => Promise<void>;
    pauseScan: () => Promise<void>;
    resumeScan: () => Promise<void>;
    cancelScan: () => Promise<void>;
    resetScan: () => void;
}

/* -------------------- SCAN IDENTIFIER -------------------- */

let scanId = 0;

/* -------------------- SCANNER STORE -------------------- */

const useScanStore = create<ScanState>((set, get) => {
    async function setPaused(paused: boolean) {
        const { status, controlling, cancelling } = get();
        const expected = paused ? "scanning" : "paused";
        if (status !== expected || controlling || cancelling) return;

        const id = scanId;
        set({ controlling: true });
        try {
            const accepted = await invoke<boolean>(paused ? "pause_scan" : "resume_scan");
            if (accepted && id === scanId && get().status === expected) {
                set({ status: paused ? "paused" : "scanning" });
            }
        } catch (error) {
            if (id === scanId) set({ error: String(error) });
        } finally {
            if (id === scanId) set({ controlling: false });
        }
    }

    return {
        ...idleState(),
        customPath: "",
        pauseScan: () => setPaused(true),
        resumeScan: () => setPaused(false),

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

        startScan: async (type, schedule, forceFresh = false) => {
            const { status } = get();
            const customPath = schedule ? schedule.path : get().customPath;
            const { performance, maxFileSizeMb, enableClamAV, incremental } = useSettingsStore.getState();
            const yara = useYaraStore.getState();

            if (isScanActive(status)) return;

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

                if (isScanActive(status)) {
                    set({ progress });
                }
            };

            /* -------------------- EXECUTE SCAN -------------------- */

            try {
                const result = await tracked("scan", () => invoke<ScanResult>("start_scan", {
                    options: {
                        incremental: useCachedResults(incremental, forceFresh, schedule?.explorer),
                        exclusions: useExclusions.getState().rules,
                        scanType: type,
                        origin: scanOrigin(schedule),
                        customPath: type === "custom" ? customPath : null,
                        performance,
                        maxFileSizeMb,
                        enableClamav: enableClamAV,
                        autoStart: useEngine.getState().mode !== "manual",
                        yaraSource: yara.enabled ? (yara.custom ? yara.source : "") : null,
                    },
                    onProgress: channel,
                }));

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
                notify(scanNotice(useNotifications.getState(), result.progress));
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

        /* -------------------- CANCEL SCAN -------------------- */

        cancelScan: async () => {
            const { status, cancelling } = get();

            if (!isScanActive(status) || cancelling) return;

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

            if (isScanActive(status)) return;

            scanId++;

            set(idleState());
        },
    };
});

function idleState() {
    return {
        status: "idle" as const,
        progress: { ...INITIAL_PROGRESS },
        activeScan: null,
        explorerPath: null,
        startedAt: null,
        completedAt: null,
        error: null,
        cancelling: false,
        controlling: false,
    };
}

export default useScanStore;
