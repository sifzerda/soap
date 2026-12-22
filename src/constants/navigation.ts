// src/constants/navigation.ts

import { LayoutDashboard, ScanSearch, ShieldAlert, ListFilter, Archive, History, Settings } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Page } from "../types/app";

interface NavigationItem {
    id: Page;
    label: string;
    icon: LucideIcon;
    description: string;
}

export const NAVIGATION: NavigationItem[] = [
    {
        id: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        description: "Scan activity and shortcuts.",
    },
    {
        id: "scan",
        label: "Scan",
        icon: ScanSearch,
        description: "Choose how to scan your computer.",
    },
    {
        id: "detections",
        label: "Detections",
        icon: ShieldAlert,
        description: "Review signature matches from a selected scan.",
    },
    {
        id: "adware",
        label: "Adware review",
        icon: ListFilter,
        description: "Check desktop apps and browser extensions for unwanted behaviour.",
    },
    {
        id: "quarantine",
        label: "Quarantine",
        icon: Archive,
        description: "Manage isolated files and detected threats.",
    },
    {
        id: "history",
        label: "History",
        icon: History,
        description: "Review previous scans and detection results.",
    },
    {
        id: "settings",
        label: "Settings",
        icon: Settings,
        description: "Configure application preferences.",
    },
];