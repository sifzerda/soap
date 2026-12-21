// src/types/scanner.ts

export type PerformanceMode = "low" | "balanced" | "high" | "adaptive";

export interface ResourceStats {
    mode: string;
    workerLimit: number;
    ceiling: number;
    cpu: number | null;
    memory: number | null;
    adjustments: number;
    reason: string;
}
type DetectionCategory = "malware" | "test";

export interface ScanError {
    path: string;
    message: string;
}

export interface Detection {
    name: string;
    category: DetectionCategory;
    path: string;
    hash: string;
    size: number;
    source: string;
}

export interface ArchiveStats {
    total: number;
    matches: number;
    noMatch: number;
    encrypted: number;
    limited: number;
    unchecked: number;
    details: {
        path: string;
        format: "Zip" | "Rar" | "SevenZip" | "Other";
        byHeader: boolean;
        status: string;
        evidence: string;
    }[];
}

export interface DetectionStats {
    cache?: { hits: number; bytes: number; stored: number; status: string };
    archives?: ArchiveStats;
    yara?: YaraStats;
    clamav?: ClamStats;
    hashed: number;
    bytesHashed: number;
    oversized: number;
    hashErrors: number;
    malwareCount: number;
    testCount: number;
    detections: Detection[];
}

export interface ScanProgress {
    resources?: ResourceStats;
    files: number;
    directories: number;
    skipped: number;
    excludedFiles?: number;
    excludedFolders?: number;
    errors: number;
    totalBytes: number;
    filesPerSecond: number;
    currentFile: string;
    elapsedMs: number;
    cancelled: boolean;
    errorDetails: ScanError[];
    detection: DetectionStats;
}

export const INITIAL_PROGRESS: ScanProgress = {
    files: 0,
    directories: 0,
    skipped: 0,
    excludedFiles: 0,
    excludedFolders: 0,
    errors: 0,
    totalBytes: 0,
    filesPerSecond: 0,
    currentFile: "",
    elapsedMs: 0,
    cancelled: false,
    errorDetails: [],

    detection: {
        hashed: 0,
        bytesHashed: 0,
        oversized: 0,
        hashErrors: 0,
        malwareCount: 0,
        testCount: 0,
        detections: [],
    },
};
export interface ScanResult {
    progress: ScanProgress;
    historyError: string | null;
}

interface ClamStats {
    enabled: boolean;
    available: boolean;
    scanned: number;
    matches: number;
    errors: number;
    excluded: number;
    limited: number;
    lastError: string | null;
}

export interface YaraStats {
    enabled: boolean;
    demo: boolean;
    rules: number;
    fingerprint: string;
    scanned: number;
    matchedFiles: number;
    excluded: number;
    errors: number;
    lastError: string | null;
}
