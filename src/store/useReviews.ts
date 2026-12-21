import { create } from "zustand";
import { decisions, updateReviews, type Decision, type Reviews } from "../utils/classify";

const storageKey = "soap-finding-reviews-v1";

function readReviews(): Reviews {
    try {
        const stored = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
        return Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, Decision] =>
            entry[0].startsWith("[") && decisions.includes(entry[1] as Decision)));
    } catch { return {}; }
}

export default create<{ reviews: Reviews; mark: (key: string, decision: Decision) => void }>((set, get) => ({
    reviews: readReviews(),
    mark: (key, decision) => {
        const reviews = updateReviews(get().reviews, key, decision);
        localStorage.setItem(storageKey, JSON.stringify(reviews));
        set({ reviews });
    },
}));
