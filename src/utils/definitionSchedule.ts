import { isScanActive } from "./scanState.ts";
import type { ScanStatus } from "../types/app";
export const schedules = [0, 6, 12, 24];
export function nextCheck(hours: number, last: number | null, retry: number | null) {
    if (!hours || !schedules.includes(hours)) return null;
    return retry ?? (last ? last + hours * 3600000 : 0);
}

export function retryTime(now: number, failures: number) {
    return now + Math.min(24, 2 ** Math.max(1, failures)) * 3600000;
}

export function canUpdate(status: ScanStatus, busy: boolean, due: number | null, now: number) {
    return !busy && !isScanActive(status) && due !== null && now >= due;
}

// Display only. FreshClam timing and retry decisions stay in the store.
export function definitionDisplay(now: number, built: number | null | undefined, due: number | null) {
    const staleAt = built ? built + 72 * 3600000 + 1 : Infinity;
    const stale = now >= staleAt;
    const dueNow = due !== null && now >= due;
    const next = Math.min(stale ? Infinity : staleAt, dueNow || due === null ? Infinity : due);
    return { stale, dueNow, next };
}
