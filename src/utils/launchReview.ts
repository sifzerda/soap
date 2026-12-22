export interface Launch {
    name: string;
    source: string;
    path: string | null;
    enabled: boolean | null;
    state: "Found" | "Missing" | "Unknown";
    indicator: string | null;
    reasons: string[];
}
export function filterLaunches(items:Launch[], kind:string, query:string) {
    const term = query.trim().toLowerCase();
    return items.filter(row => {
        if (kind === "flags" && !row.reasons.length) return false;
        if (kind === "tasks" && row.enabled == null) return false;
        if (kind === "startup" && row.enabled != null) return false;
        if (kind === "missing" && row.state !== "Missing") return false;
        if (kind === "unknown" && row.state !== "Unknown") return false;
        return [row.name,row.source,row.path,row.indicator,...row.reasons].some(s=>s?.toLowerCase().includes(term));
    });
}
