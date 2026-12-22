// src/types/app.ts

export type Page = "dashboard" | "scan" | "detections" | "adware" | "quarantine" | "history" | "settings";
export type ScanType = "quick" | "full" | "custom";
export type ScanStatus = "idle" | "scanning" | "paused" | "completed" | "cancelled" | "failed";