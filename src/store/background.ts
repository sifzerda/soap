import { listen } from "@tauri-apps/api/event";
import useAppStore from "./useAppStore";

export function initialiseBackground() {
    let active = true;
    const subscriptions = [
        listen<string>("soap-page", ({ payload }) => {
            if (active && (payload === "scan" || payload === "settings")) {
                window.dispatchEvent(new Event("soap-show-shield"));
                useAppStore.getState().setActivePage(payload);
            }
        }),
        listen("soap-background-tick", () => {
            if (active) window.dispatchEvent(new Event("soap-background-tick"));
        }),
    ];
    for (const subscription of subscriptions) {
        void subscription.catch(error => console.error("Tray event unavailable", error));
    }
    return () => {
        active = false;
        for (const subscription of subscriptions) void subscription.then(stop => stop()).catch(() => {});
    };
}
