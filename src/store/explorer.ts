import { isScanActive } from "../utils/scanState";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import useScanStore from "./useScanStore";
import useAppStore from "./useAppStore";
import useEngine from "./useEngine";
import useDefinitions from "./useDefinitions";

let pending: string | null = null;
let reading = false;
const busy = () => isScanActive(useScanStore.getState().status) ||
    !!useEngine.getState().action || !!useDefinitions.getState().phase;

export function initialiseExplorer() {
    let active = true;
    let timer = 0;
    let unsubscribe: (() => void) | undefined;
    const wake = () => {
        if (!active) return;
        window.clearTimeout(timer);
        timer = window.setTimeout(drain, 100);
    };
    async function drain() {
        if (!active) return;
        if (reading || busy()) {
            timer = window.setTimeout(drain, 1500);
            return;
        }
        reading = true;
        try {
            pending ??= await invoke<string | null>("take_explorer_request");
            if (!active || !pending) return;
            if (busy()) { wake(); return; }
            window.dispatchEvent(new Event("soap-show-shield"));
            const path = pending;
            pending = null;
            useAppStore.getState().setActivePage("scan");
            await useScanStore.getState().startScan("custom", { path, explorer: true });
            wake();
        } catch (error) {
            if (!active) return;
            useAppStore.getState().setActivePage("scan");
            useScanStore.setState({ error: String(error) });
        } finally { reading = false; }
    }
    void listen("soap-explorer", wake).then(stop => {
        if (!active) { stop(); return; }
        unsubscribe = stop;
        wake();
    }).catch(() => wake());
    window.addEventListener("focus", wake);
    return () => {
        active = false;
        window.clearTimeout(timer);
        unsubscribe?.();
        window.removeEventListener("focus", wake);
    };
}
