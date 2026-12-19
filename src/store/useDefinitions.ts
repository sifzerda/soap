import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Channel, invoke } from "@tauri-apps/api/core";
import useClamAVStore from "./useClamAVStore";

interface Definitions {
    bytes: number;
    daily: number | null;
    built: number | null;
    missing: string[];
    ready: boolean;
}

interface Outcome {
    definitions: Definitions;
    changed: boolean;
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
    update: () => Promise<void>;
}

const useDefinitions = create<State>()(persist((set, get) => ({
    info: null, checking: false, phase: "", error: "", message: "",
    lastCheck: null, lastChange: null,

    refresh: async () => {
        if (get().checking || get().phase) return;
        set({ checking: true });
        try {
            const info = await invoke<Definitions>("definition_status");
            set({ info, checking: false });
        } catch (error) {
            set({ checking: false, info: null, error: String(error) });
        }
    },

    update: async () => {
        if (get().phase || get().checking) return;
        set({ phase: "Starting FreshClam…", error: "", message: "" });
        let active = true;
        try {
            const channel = new Channel<string>();
            channel.onmessage = (phase) => { if (active) set({ phase }); };
            const result = await invoke<Outcome>("update_definitions", { onProgress: channel });
            const now = Date.now();
            set({
                info: result.definitions, lastCheck: now,
                lastChange: result.changed ? now : get().lastChange,
                message: (result.changed ? "Daily version changed. " : "Daily version unchanged. ") + result.message,
            });
        } catch (error) {
            set({ error: String(error) });
        } finally {
            active = false;
            set({ phase: "" });
            await useClamAVStore.getState().refreshStatus();
        }
    },
}), {
    name: "soap-definition-activity",
    partialize: ({ lastCheck, lastChange }) => ({ lastCheck, lastChange }),
}));

export default useDefinitions;
