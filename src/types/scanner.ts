// src/types/scanner.ts

export type PerformanceMode = "low" | "balanced" | "high";

export interface ScanError {
    path: string;
    message: string;
}

export interface ScanProgress {
    files: number;
    directories: number;
    skipped: number;
    errors: number;
    totalBytes: number;
    filesPerSecond: number;
    currentFile: string;
    elapsedMs: number;
    cancelled: boolean;
    errorDetails: ScanError[];
}

export const INITIAL_PROGRESS: ScanProgress = {
    files: 0,
    directories: 0,
    skipped: 0,
    errors: 0,
    totalBytes: 0,
    filesPerSecond: 0,
    currentFile: "",
    elapsedMs: 0,
    cancelled: false,
    errorDetails: [],
};