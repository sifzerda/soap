export type Frequency = "manual" | "daily" | "weekly";
export function frequency(value: unknown): Frequency {
    return value === "daily" || value === "weekly" ? value : "manual";
}
export function timestamp(value: unknown, now: number) {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= now ? value : 0;
}
export function due(mode: Frequency, success: number, attempt: number, now: number) {
    if (frequency(mode) === "manual") return false;
    const last = timestamp(success, now);
    const tried = timestamp(attempt, now);
    return (!tried || now - tried >= 3600000) &&
        (!last || now - last >= (mode === "weekly" ? 7 : 1) * 86400000);
}
