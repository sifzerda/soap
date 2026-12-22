import type { ScanStatus } from "../types/app";

export function dashboardState(status: ScanStatus, matches: number, errors: number) {
    switch (status) {
        case "scanning": return ["Scan in progress", "View progress", "live"];
        case "paused": return ["Scan paused", "View controls", "attention"];
        case "cancelled": return ["Scan cancelled", "View details", "attention"];
        case "failed": return ["Scan failed", "View details", "attention"];
        case "completed":
            if (matches) return ["Findings to review", "View results", "attention"];
            if (errors) return ["Completed with errors", "View details", "attention"];
            return ["Scan complete", "View results", "idle"];
        default: return ["Ready to scan", "Set up quick scan", "idle"];
    }
}

export function matchesSetting(query: string, terms: string) {
    const words = terms.toLowerCase();
    return query.toLowerCase().trim().split(/\s+/).every(part => words.includes(part));
}
