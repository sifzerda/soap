// src/store/useClamAVStore.ts

import { shallow } from "zustand/vanilla/shallow";
import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";

import type { ClamAVStatus } from "../types/clamav";

interface ClamAVState {
    status: ClamAVStatus | null;
    loading: boolean;
    error: string | null;
    refreshStatus: () => Promise<void>;
}

const useClamAVStore = create<ClamAVState>((set, get) => ({
    status: null,
    loading: false,
    error: null,

    refreshStatus: async () => {
        if (get().loading) return;

        set({
            loading: true,
            error: null,
        });

        try {
            const status = await invoke<ClamAVStatus>("get_clamav_status");

            set(previous => ({
                status: shallow(previous.status, status) ? previous.status : status,
                loading: false,
            }));
        } catch (error) {
            set({
                status: null,
                loading: false,
                error: String(error),
            });
        }
    },
}));

export default useClamAVStore;