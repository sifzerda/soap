// src/types/scanner.ts

export interface ScanProgress {
    files: number;
    directories: number;
    skipped: number;
    errors: number;
    currentFile: string;
    elapsedMs: number;
    cancelled: boolean;
}

export const INITIAL_PROGRESS: ScanProgress = {
    files: 0,
    directories: 0,
    skipped: 0,
    errors: 0,
    currentFile: "",
    elapsedMs: 0,
    cancelled: false,
};