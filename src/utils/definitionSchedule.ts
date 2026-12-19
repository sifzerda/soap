export const schedules = [0, 6, 12, 24];
export function nextCheck(hours: number, last: number | null, retry: number | null) {
    if (!hours || !schedules.includes(hours)) return null;
    return retry ?? (last ? last + hours * 3600000 : 0);
}

export function retryTime(now: number, failures: number) {
    return now + Math.min(24, 2 ** Math.max(1, failures)) * 3600000;
}

export function canUpdate(status: string, busy: boolean, due: number | null, now: number) {
    return !busy && !["scanning", "paused"].includes(status) && due !== null && now >= due;
}
