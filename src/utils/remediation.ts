import type { ReviewItem } from "./adware";
import type { DetectionStats } from "../types/scanner";
import { classify, reviewKey, type Reviews } from "./classify.ts";

export function recoveryCandidates(stats: DetectionStats) {
    const rows = [];
    for (const [index,item] of stats.detections.entries()) {
        if (item.category !== "malware") continue;
        const group = classify(item);
        if (group !== "Adware" && group !== "Potentially unwanted") continue;
        rows.push({item,index,group,key:reviewKey(item,stats.yara?.fingerprint)});
    }
    return rows;
}

export function isBlocked(key: ReturnType<typeof reviewKey>, reviews: Reviews) {
    return !key || reviews[key] === "Suspected false positive";
}

export function chromePlan(row:ReviewItem) {
    if (row.kind!=="Extension" || row.firefox || !row.indicator) return "";
    const m=/^Chrome · (Default|Profile \d{1,8}) · ([a-p]{32}) · (\d+(?:\.\d+){0,3})$/.exec(row.location);
    if (!m) return "";
    return JSON.stringify({id:m[2],version:m[3],name:row.name,rule:row.indicator});
}
