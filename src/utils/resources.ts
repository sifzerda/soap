import type { ResourceStats } from "../types/scanner";

function percent(value: number | null) {
    return value !== null && Number.isFinite(value) && value >= 0 && value <= 100 ? value + "%" : "—";
}

export function resourceMetrics(stats?: ResourceStats) {
    if (!stats?.mode || !stats.workerLimit || !stats.ceiling) return [];
    return [
        ["System CPU", percent(stats.cpu)],
        ["System RAM", percent(stats.memory)],
        ["Worker limit", stats.workerLimit + " / " + stats.ceiling],
        ["Adjustments", String(stats.adjustments)],
    ];
}
