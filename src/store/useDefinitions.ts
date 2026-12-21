import { notify, useNotifications } from "./notifications";
import { definitionNotice } from "../utils/notifications";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Channel, invoke } from "@tauri-apps/api/core";
import useClamAVStore from "./useClamAVStore";

import { nextCheck, retryTime, canUpdate } from "../utils/definitionSchedule";
import useScanStore from "./useScanStore";
import useEngine from "./useEngine";

interface Activity { time: number; automatic: boolean; success: boolean; detail: string }
interface Definitions {
    databases: { name: string; file: string; version: number; signatures: number; built: number }[];
    invalid: string[];
    bytes: number;
    daily: number | null;
    built: number | null;
    missing: string[];
    ready: boolean;
}

interface Outcome {
    definitions: Definitions;
    changed: boolean;
    fingerprint: string;
    message: string;
}

interface State {
    info: Definitions | null;
    checking: boolean;
    phase: string;
    error: string;
    message: string;
    lastCheck: number | null;
    lastChange: number | null;
    refresh: () => Promise<void>;
    update: (automatic?: boolean) => Promise<void>;
    hours: number;
    failures: number;
    retry: number | null;
    baseline: string;
    integrity: string;
    history: Activity[];
    schedule: (hours: number) => void;
    verify: () => Promise<void>;
}

const useDefinitions = create<State>()(persist((set, get) => ({
    info: null, checking: false, phase: "", error: "", message: "",
    lastCheck: null, lastChange: null,
    hours: 0, failures: 0, retry: null, history: [], baseline: "", integrity: "",
    schedule: hours => set({ hours }),

    verify: async () => {
        if (!get().baseline || get().checking || get().phase) return;
        set({ phase: "Verifying local databases…", integrity: "", error: "", message: "" });
        try {
            const hash = await invoke<string>("verify_definitions");
            if (hash !== get().baseline) throw new Error("Database contents differ from the last successful check. Review FreshClam logs and check for external updates.");
            set({ integrity: "Selected database files match the last successful check." });
        } catch (error) {
            set({ error: String(error) });
        } finally {
            set({ phase: "" });
        }
    },

    refresh: async () => {
        if (get().checking || get().phase) return;
        set({ checking: true, integrity: "", error: "" });
        try {
            const info = await invoke<Definitions>("definition_status");
            set({ info, checking: false });
        } catch (error) {
            set({ checking: false, info: null, error: String(error) });
        }
    },

    update: async (automatic = false) => {
        if (get().phase || get().checking) return;
        set({ phase: "Starting FreshClam…", integrity: "", retry: retryTime(Date.now(), 1), error: "", message: "" });
        let active = true;
        try {
            const channel = new Channel<string>();
            channel.onmessage = (phase) => { if (active) set({ phase }); };
            const result = await invoke<Outcome>("update_definitions", { onProgress: channel });
            const now = Date.now();
            set({
                info: result.definitions, lastCheck: now, failures: 0, retry: null, baseline: result.fingerprint,
                history: [{ time: now, automatic, success: true, detail: "Daily " + result.definitions.daily + " · " + result.message }, ...get().history].slice(0, 50),
                lastChange: result.changed ? now : get().lastChange,
                message: (result.changed ? "Daily version changed. " : "Daily version unchanged. ") + result.message,
            });
            notify(definitionNotice(useNotifications.getState(), result.changed));
        } catch (error) {
            const now = Date.now();
            const failures = get().failures + 1;
            let info: Definitions | null = null;
            try { info = await invoke<Definitions>("definition_status"); } catch { /* retain the original error */ }
            set({ info, failures, retry: retryTime(now, failures), error: String(error),
                history: [{ time: now, automatic, success: false, detail: String(error) }, ...get().history].slice(0, 50) });
        } finally {
            active = false;
            set({ phase: "" });
            await useClamAVStore.getState().refreshStatus();
        }
    },
}), {
    name: "soap-definition-activity",
    partialize: ({ lastCheck, lastChange, hours, history, failures, retry, baseline }) => ({ lastCheck, lastChange, hours, history, failures, retry, baseline }),
}));

export default useDefinitions;

export function scheduleDefinitions() {
    const tick = () => {
        const state = useDefinitions.getState();
        const due = nextCheck(state.hours, state.lastCheck, state.retry);
        const busy = !!state.phase || state.checking || !!useEngine.getState().action;
        if (canUpdate(useScanStore.getState().status, busy, due, Date.now())) void state.update(true);
    };
    window.addEventListener("soap-background-tick", tick);
    const initial = window.setTimeout(tick, 5000);
    const timer = window.setInterval(tick, 60000);
    return () => {
        window.removeEventListener("soap-background-tick", tick);
        window.clearTimeout(initial);
        window.clearInterval(timer);
    };
}
