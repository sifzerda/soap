import { create } from "zustand";
import { persist } from "zustand/middleware";
import { addRule, restoreRules, type Exclusion } from "../utils/exclusions";

interface State {
    rules: Exclusion[];
    add: (rule: Exclusion) => void;
    remove: (rule: Exclusion) => void;
}

export default create<State>()(persist(set => ({
    rules: [],
    add: rule => set(state => ({ rules: addRule(state.rules, rule) })),
    remove: rule => set(state => ({ rules: state.rules.filter(item => item !== rule) })),
}), {
    name: "soap-exclusions",
    partialize: ({ rules }) => ({ rules }),
    merge: (saved, current) => ({ ...current, rules: restoreRules((saved as { rules?: unknown })?.rules) }),
}));
