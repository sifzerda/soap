import type { Entry } from "../hooks/useHistoryPage";
import type { ScanProgress } from "../types/scanner";
import { classify } from "./classify.ts";

export function readReport(value: string): ScanProgress {
    const data = JSON.parse(value) as ScanProgress;
    if (!Array.isArray(data?.detection?.detections) || !Array.isArray(data.errorDetails)) {
        throw Error("This report uses an unsupported format.");
    }
    return data;
}

export function pageStats(rows: Entry[]) {
    return rows.reduce((s, e) => ({
        files: s.files + e.files, matches: s.matches + e.malwareCount, tests: s.tests + e.testCount,
        partial: s.partial + Number(e.cancelled),
    }), { files: 0, matches: 0, tests: 0, partial: 0 });
}

export function groups(report: ScanProgress) {
    const counts = new Map<string, number>();
    for (const item of report.detection.detections) {
        const label = classify(item);
        counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]));
}

export function coverage(report: ScanProgress) {
    const d = report.detection;
    const recycled = d.cache?.hits ?? 0;
    return [
        { label: "SHA-256", checked: d.hashed, total: report.files, cached: 0, enabled: true },
        { label: "ClamAV", checked: d.clamav?.scanned ?? 0, total: d.hashed, cached: d.clamav?.enabled ? recycled : 0, enabled: d.clamav?.enabled },
        { label: "YARA-X", checked: d.yara?.scanned ?? 0, total: d.hashed, cached: d.yara?.enabled ? recycled : 0, enabled: d.yara?.enabled },
    ];
}

export function compareRows(current: ScanProgress, other: ScanProgress) {
    const fields = [
        ["Included files", (s: ScanProgress) => s.files],
        ["Files hashed", (s: ScanProgress) => s.detection.hashed],
        ["Active seconds", (s: ScanProgress) => s.elapsedMs / 1000],
        ["Files per second", (s: ScanProgress) => s.filesPerSecond],
        ["MiB read", (s: ScanProgress) => s.detection.bytesHashed / 1048576],
        ["Reused results", (s: ScanProgress) => s.detection.cache?.hits],
        ["Non-test matches", (s: ScanProgress) => s.detection.malwareCount],
        ["Errors", (s: ScanProgress) => s.errors],
    ] as const;
    return fields.map(([name,get]) => {
        const a = get(current), b = get(other);
        return { name, current: a, other: b, delta: a == null || b == null ? undefined : a - b };
    });
}

export function cell(value: unknown) {
    let text = String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ");
    if (/^\s*[=+@\-＝＋＠－]/u.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
}

function* csvLines(entry: Entry, report: ScanProgress) {
    const d = report.detection;
    yield "\ufeff" + ["scanId","kind","startedUTC","cancelled","files","hashed","nonTest","tests",
        "totalErrors","rowType","path","category","engine","nameOrMessage","sha256","bytes"].map(cell).join(",") + "\r\n";
    const base = [entry.id,entry.kind,new Date(entry.started).toISOString(),entry.cancelled,report.files,d.hashed,
        d.malwareCount,d.testCount,report.errors];
    const prefix = base.map(cell).join(",") + ",";
    const line = (...fields: unknown[]) => prefix + fields.map(cell).join(",") + "\r\n";
    yield line("summary",entry.roots,"","","","",report.totalBytes);
    for (const f of d.detections) yield line("finding",f.path,classify(f),f.source,f.name,f.hash,f.size);
    for (const e of report.errorDetails) yield line("error",e.path,"","",e.message,"","");
    for (const a of d.archives?.details ?? []) yield line("archive",a.path,a.status,a.format,a.evidence,"","");
}

export function csvBlob(entry: Entry, report: ScanProgress) {
    const parts: Blob[] = [];
    let chunk = "";
    for (const line of csvLines(entry, report)) {
        chunk += line;
        if (chunk.length >= 65536) {
            parts.push(new Blob([chunk]));
            chunk = "";
        }
    }
    return new Blob([...parts, chunk], {type:"text/csv;charset=utf-8"});
}

export function toCsv(entry: Entry, report: ScanProgress) {
    let text = "";
    for (const line of csvLines(entry, report)) text += line;
    return text;
}

export function toJson(entry: Entry, report: ScanProgress) {
    return JSON.stringify({ schema: "soap.scan.v1", scan: entry, report }, null, 2);
}
