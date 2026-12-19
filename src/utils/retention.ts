export const intervals = [0, 7, 30, 60, 90];

export function reviewInterval(value: string | null) {
    const days = Number(value);
    return intervals.includes(days) ? days : 0;
}

export function reviewDue(time: number, days: number, now = Date.now()) {
    return days > 0 && intervals.includes(days) && now - time >= days * 86_400_000;
}
