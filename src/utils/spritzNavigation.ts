export const shortcuts = ["Cleanup", "Disk", "Startup"] as const;
export type Destination = typeof shortcuts[number];

export const sections = [
    "Cleanup", "Browsers", "App caches", "Developer", "Disk", "Duplicates",
    "Startup", "Uninstaller", "Leftovers", "Privacy", "Exclusions", "Settings",
] as const;

export type Section = typeof sections[number];
export interface ToolProps {
    busy: boolean;
    onBusy: (busy: boolean) => void;
}
