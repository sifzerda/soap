import { create } from "zustand";
import { persist } from "zustand/middleware";

interface RuleSettings {
    enabled: boolean;
    custom: boolean;
    source: string;
    previous: string;
    count: number;
    fingerprint: string;
    enable: (enabled: boolean) => void;
    select: (custom: boolean) => void;
    save: (source: string, count: number, fingerprint: string) => void;
}

const useYaraStore = create<RuleSettings>()(persist((set) => ({
    enabled: false,
    custom: false,
    source: "",
    previous: "",
    count: 0,
    fingerprint: "",
    enable: (enabled) => set({ enabled }),
    select: (custom) => set({ custom }),
    save: (source, count, fingerprint) => set(state => ({
        previous: state.source === source ? state.previous : state.source,
        source, count, fingerprint, custom: true,
    })),
}), { name: "soap-local-yara" }));

export default useYaraStore;
