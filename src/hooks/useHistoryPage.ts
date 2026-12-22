import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { createReportReader } from "../utils/reportReader";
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

interface HistoryPage {
    entries: Entry[];
    total: number;
}

export const watchReport = createReportReader(id => invoke<string>("get_scan_report", { id }));

const PAGE_SIZE = 25;

export function useHistoryPage(query = "") {
    const search = query.trim();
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

    const pages = Math.ceil((data?.total ?? 0) / PAGE_SIZE);
    return { page, pages, setPage, data, error, completed, refresh: () => setRevision(n => n + 1) };
}
