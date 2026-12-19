// src/types/clamav.ts

export interface ClamAVStatus {
    installed: boolean;
    running: boolean;
    version: string | null;
    databaseVersion: string | null;
    databaseDate: string | null;
    error: string | null;
}