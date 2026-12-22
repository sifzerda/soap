import { readReport } from "./reports.ts";
import type { ScanProgress } from "../types/scanner";

// Share a read only while the native command is pending. A later request always
// consults SQLite again, and an abandoned request never parses the report.
export function createReportReader(fetch: (id: number) => Promise<string>) {
    const pending = new Map<number, Promise<() => ScanProgress>>();

    return (id: number, receive: (report: ScanProgress) => void, fail: (error: string) => void) => {
        let request = pending.get(id);
        if (!request) {
            request = fetch(id).then(raw => {
                let parsed: ScanProgress | undefined;
                return () => parsed ??= readReport(raw);
            }).finally(() => pending.delete(id));
            pending.set(id, request);
        }
        let active = true;
        request.then(parse => {
            if (active) receive(parse());
        }).catch(error => {
            if (active) fail(String(error));
        });
        return () => { active = false; };
    };
}
