import type { ScanType } from "../types/app";

export interface Plan {
    type: ScanType;
    path: string;
    day: number; // -1 daily, otherwise Sunday = 0
    time: string;
}
export interface Schedule extends Plan {
    id: string;
    enabled: boolean;
    cursor: number;
}

export function validPlan(p: Plan) {
    return ["quick", "full", "custom"].includes(p.type)
        && (p.type !== "custom" || (typeof p.path === "string" && !!p.path.trim()))
        && Number.isInteger(p.day) && p.day >= -1 && p.day <= 6
        && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time);
}

// Construct each date in local calendar time so daylight saving does not shift future runs.
function occurrence(plan: Plan, now: number, direction: 1 | -1) {
    if (!validPlan(plan)) return null;
    const base = new Date(now);
    const [hours, minutes] = plan.time.split(":").map(Number);
    for (let offset = 0; offset <= 7; offset++) {
        const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset * direction, hours, minutes);
        if (plan.day !== -1 && date.getDay() !== plan.day) continue;
        if (direction === 1 ? date.getTime() > now : date.getTime() <= now) return date.getTime();
    }
    return null;
}

export function nextRun(row: Schedule) {
    return row.enabled ? occurrence(row, row.cursor, 1) : null;
}

export function dueRun(rows: Schedule[], now: number, busy: boolean) {
    if (busy) return null;
    let choice: { row: Schedule; slot: number } | null = null;
    for (const row of rows) {
        if (!row.enabled || !Number.isFinite(row.cursor)) continue;
        const slot = occurrence(row, now, -1);
        if (slot !== null && slot > row.cursor && (!choice || slot < choice.slot)) choice = { row, slot };
    }
    return choice;
}

export function samePlan(a: Plan, b: Plan) {
    return a.type === b.type && a.day === b.day && a.time === b.time &&
        (a.type !== "custom" || a.path.toLowerCase() === b.path.toLowerCase());
}
