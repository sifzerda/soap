import { create } from "zustand";
import { persist } from "zustand/middleware";
import { invoke } from "@tauri-apps/api/core";
import { defaults, type Notice, type Preferences } from "../utils/notifications";

export const useNotifications = create<Preferences>()(persist(() => ({ ...defaults }), {
    name: "soap-notifications",
}));

export function sendNotice(kind: Notice | "test") {
    return invoke<void>("send_notice", { kind });
}

export function notify(kind: Notice | null) {
    if (kind) void sendNotice(kind).catch(() => console.warn("Soap could not send a desktop notification."));
}
