import type {ClamAVStatus} from "../types/clamav";

export type Edition = "shield" | "combined" | "spritz";
export function guide(edition: Edition) {
    const steps: [string,string][] = [];
    if (edition !== "spritz") steps.push(
        ["Choose your detection tools", "Open Detection to check ClamAV and its definitions. Shield scans on demand or on a schedule."],
        ["Start with a folder", "Choose Custom Scan to review a small folder. Check the scan report for skipped files and errors before acting on findings."]
    );
    if (edition !== "shield") steps.push(
        ["Preview a cleanup", "In Spritz, review the paths and sizes before selecting items. Exclude files you want to keep."],
        ["Explore disk usage", "Open Disk to see which folders use space. Reviewing disk usage leaves your files unchanged."]
    );
    return steps;
}
export function engineLabel(enabled:boolean,status:ClamAVStatus|null,error:string|null) {
    if (!enabled) return "Off for scans";
    if (error) return "Status unavailable";
    if (!status) return "Checking…";
    if (status.starting) return "Starting";
    if (status.error) return "Needs attention";
    if (status.running) return status.databaseVersion ? "Running" : "Running · database unknown";
    return status.installed ? "Stopped" : "Setup needed";
}
