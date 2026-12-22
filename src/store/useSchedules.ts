import { pollWhile } from "../utils/pollWhile";
import { isScanActive } from "../utils/scanState";
import { create } from "zustand";
import useScanStore from "./useScanStore";
import useEngine from "./useEngine";
import useDefinitions from "./useDefinitions";
import { dueRun, samePlan, validPlan, type Plan, type Schedule } from "../utils/scanSchedule";

interface Run {
    id: string;
    type: Plan["type"];
    slot: number;
    started: number;
    status: string;
    detail: string;
}
interface Data { rows: Schedule[]; history: Run[] }
const key = "soap-scan-schedules-v1";
const useSchedules = create<Data & { error: string }>(() => ({ rows: [], history: [], error: "" }));
export default useSchedules;

function read(): Data {
    const raw = localStorage.getItem(key);
    if (!raw) return { rows: [], history: [] };
    const data = JSON.parse(raw) as Data;
    if (!Array.isArray(data.rows) || !Array.isArray(data.history) ||
        !data.rows.every(r => validPlan(r) && typeof r.id === "string" && typeof r.enabled === "boolean" && Number.isFinite(r.cursor)))
        throw new Error("Saved schedules are unreadable. Automatic scans have paused.");
    return data;
}

function save(data: Data) {
    localStorage.setItem(key, JSON.stringify(data));
    useSchedules.setState({ ...data, error: "" });
}

function report(reason: unknown) {
    useSchedules.setState({ error: String(reason) });
}

async function change(fn: (data: Data) => Data) {
    try {
        await navigator.locks.request(key, () => save(fn(read())));
        return true;
    } catch (error) { report(error); return false; }
}

export function addSchedule(plan: Plan) {
    return change(data => {
        if (!validPlan(plan)) throw new Error("Select a valid time and scan target.");
        if (data.rows.some(r => samePlan(r, plan))) throw new Error("This schedule already exists.");
        const row = { ...plan, enabled: true, id: crypto.randomUUID(), cursor: Date.now() };
        return { ...data, rows: [...data.rows, row] };
    });
}

export function updateSchedule(id: string, enabled?: boolean) {
    return change(data => ({ ...data, rows: enabled === undefined
        ? data.rows.filter(r => r.id !== id)
        : data.rows.map(r => r.id === id ? { ...r, enabled, cursor: Date.now() } : r) }));
}

async function tick() {
    // Hold a separate lease through completion. Schedule edits can still be saved.
    await navigator.locks.request(key + "-running", { ifAvailable: true }, async lease => {
        if (!lease) return;
        const job = await navigator.locks.request(key, () => {
            const data = read();
            const scan = useScanStore.getState();
            const defs = useDefinitions.getState();
            const busy = isScanActive(scan.status) || !!useEngine.getState().action || !!defs.phase || defs.checking;
            const now = Date.now();
            const due = dueRun(data.rows, now, busy);
            let changed = false;
            for (const run of data.history) {
                if (run.status === "running") { run.status = "interrupted"; changed = true; }
            }
            if (!due) {
                if (changed) save(data);
                return null;
            }
            const { row, slot } = due;
            const run: Run = { id: crypto.randomUUID(), type: row.type, slot, started: now, status: "running", detail: "" };
            row.cursor = slot;
            data.history = [run, ...data.history].slice(0, 50);
            save(data); // Persist the claim before starting, including across restarts.
            return { id: run.id, result: scan.startScan(row.type, { path: row.path }) };
        });
        if (!job) return;
        let status: string;
        let detail: string;
        try {
            await job.result;
            const state = useScanStore.getState();
            status = state.status;
            detail = state.error ?? "";
        } catch (error) { status = "failed"; detail = String(error); }
        await change(data => ({ ...data, history: data.history.map(r => r.id === job.id ? { ...r, status, detail } : r) }));
    });
}

export function initialiseSchedules() {
    const sync = () => {
        try { useSchedules.setState({ ...read(), error: "" }); } catch (error) { report(error); }
    };
    const onStorage = (event: StorageEvent) => {
        if (event.key === key || event.key === null) sync();
    };
    const check = () => { void tick().catch(report); };
    sync();
    const stop = pollWhile(useSchedules.subscribe, () => {
        const { rows, history, error } = useSchedules.getState();
        return !!error || rows.some(row => row.enabled) || history.some(run => run?.status === "running");
    }, check, { initial: 7000, interval: 15000, background: true });
    // Keep focus and storage events available even when all plans are disabled.
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", check);
    return () => {
        stop();
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("focus", check);
    };
}
