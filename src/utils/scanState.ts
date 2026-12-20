import type { ScanStatus } from "../types/app";

export function isScanActive(status: ScanStatus) {
    return status === "scanning" || status === "paused";
}

export function scanOrigin(schedule?: { explorer?: boolean }): "manual" | "scheduled" | "explorer" {
    if (!schedule) return "manual";
    return schedule.explorer ? "explorer" : "scheduled";
}
