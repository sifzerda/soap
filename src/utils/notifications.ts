export const defaults = { completed: false, findings: false, definitions: false };
export type Preferences = typeof defaults;
export type Notice = keyof Preferences;

export function scanNotice(p: Preferences, scan: {
    cancelled: boolean;
    detection: { malwareCount: number; testCount: number; detections: unknown[] };
}): Notice | null {
    const d = scan.detection;
    if (p.findings === true && (d.malwareCount > 0 || d.testCount > 0 || d.detections.length > 0)) return "findings";
    return !scan.cancelled && p.completed === true ? "completed" : null;
}

export function definitionNotice(p: Preferences, changed: boolean): Notice | null {
    return p.definitions === true && changed ? "definitions" : null;
}
