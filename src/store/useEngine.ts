import { create } from "zustand";
import { persist } from "zustand/middleware";
import { invoke } from "@tauri-apps/api/core";
import useClamAVStore from "./useClamAVStore";
import useSettingsStore from "./useSettingsStore";

type Startup = "scan" | "launch" | "manual";

interface Engine {
    mode: Startup;
    idle: number;
    action: "starting" | "stopping" | null;
    error: string | null;
    setMode: (mode: Startup) => void;
    setIdle: (minutes: number) => Promise<void>;
    control: (start: boolean) => Promise<void>;
}

const useEngine = create<Engine>()(persist((set, get) => ({
    mode: "scan",
    idle: 10,
    action: null,
    error: null,
    setMode: (mode) => set({ mode }),
    setIdle: async (minutes) => {
        try {
            await invoke("set_engine_idle", { minutes });
            set({ idle: minutes });
        } catch (error) {
            set({ error: String(error) });
        }
    },
    control: async (start) => {
        if (get().action) return;
        set({ action: start ? "starting" : "stopping", error: null });
        try {
            await invoke("control_engine", { start });
        } catch (error) {
            set({ error: String(error) });
        } finally {
            set({ action: null });
            await useClamAVStore.getState().refreshStatus();
        }
    },
}), {
    name: "soap-engine-preferences",
    partialize: ({ mode, idle }) => ({ mode, idle }),
}));

let initialised = false;

export function initialiseEngine() {
    const engine = useEngine.getState();
    if (!initialised) {
        initialised = true;
        void engine.setIdle(engine.idle);
        if (engine.mode === "launch" && useSettingsStore.getState().enableClamAV) void engine.control(true);
    }
    const refresh = useClamAVStore.getState().refreshStatus;
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => window.clearInterval(timer);
}

export default useEngine;
