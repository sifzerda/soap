import { create } from "zustand";
import { persist } from "zustand/middleware";
import { addRule, restoreRules, type Exclusion } from "../utils/exclusions";

interface State {
    rules: Exclusion[];
    add: (rule: Exclusion) => void;
    remove: (rule: Exclusion) => void;
}

function makeStore(name: string) { return create<State>()(persist(set => ({
    rules: [],
    add: rule => set(state => ({ rules: addRule(state.rules, rule) })),
    remove: rule => set(state => ({ rules: state.rules.filter(item => item !== rule) })),
}), {
    name,
    partialize: ({ rules }) => ({ rules }),
    merge: (saved, current) => ({ ...current, rules: restoreRules((saved as { rules?: unknown })?.rules) }),
}));

}
const shield = makeStore("soap-exclusions");
export default shield;
export const useCleanupExclusions = import.meta.env.VITE_SOAP_SUITE === "1" ? makeStore("spritz-exclusions") : shield;
