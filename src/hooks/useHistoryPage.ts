import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import useScanStore from "../store/useScanStore";

export interface Entry {
    id: number;
    kind: string;
    roots: string;
    started: number;
    finished: number;
    cancelled: boolean;
    files: number;
    malwareCount: number;
    testCount: number;
}

export interface HistoryPage {
    entries: Entry[];
    total: number;
}

export const PAGE_SIZE = 25;

export function useHistoryPage(search = "") {
    const completed = useScanStore(state => state.completedAt);
    const [page, setPage] = useState(0);
    const [revision, setRevision] = useState(0);
    const [data, setData] = useState<HistoryPage | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        setError("");
        setData(null);
        const timer = window.setTimeout(() => {
            invoke<HistoryPage>("get_scan_history", { search, page }).then(result => {
                if (active) setData(result);
            }).catch(reason => { if (active) setError(String(reason)); });
        }, search ? 200 : 0);
        return () => { active = false; window.clearTimeout(timer); };
    }, [page, search, revision, completed]);

    return { page, setPage, data, error, completed, refresh: () => setRevision(n => n + 1) };
}
