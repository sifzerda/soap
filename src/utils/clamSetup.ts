import type { ClamAVStatus } from "../types/clamav";

export interface Setup {
    root: string;
    daemon: boolean;
    updater: boolean;
    missing: string[];
    issues: string[];
}

interface Definitions {
    missing: string[];
    invalid: string[];
    daily: number | null;
    built: number | null;
}

export function setupStep(setup: Setup, status: ClamAVStatus | null, info: Definitions | null,
    enabled: boolean, now = Date.now()) {
    if (!status) return "Checking engine";
    if (status.starting) return "Starting";
    if (status.running && !status.managedPid) return "External engine";
    if (!setup.daemon || !setup.updater) return "Install ClamAV";
    if (setup.issues.length) return "Review configuration";
    if (setup.missing.length) return "Create configuration";
    if (!info) return "Check definitions";
    if (info.invalid.length || info.missing.length || info.daily == null) return "Update definitions";
    if (!info.built || now - info.built > 72 * 3600000) return "Check for updates";
    if (!status.running) return status.managedPid ? "Engine unresponsive" : "Start engine";
    if (status.databaseVersion !== String(info.daily)) return "Database mismatch";
    return enabled ? "Ready" : "Scanning disabled";
}
