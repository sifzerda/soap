import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import WindowsSchedule from "./WindowsSchedule";
import { CalendarClock } from "lucide-react";
import Panel from "../ui/Panel";
import useSchedules, { addSchedule, updateSchedule } from "../../store/useSchedules";
import { nextRun } from "../../utils/scanSchedule";
import type { ScanType } from "../../types/app";

const days = ["Every day", "Every Sunday", "Every Monday", "Every Tuesday", "Every Wednesday", "Every Thursday", "Every Friday", "Every Saturday"];
const field = "rounded-lg border border-border bg-background px-3 py-2";
const date = (ms: number) => new Date(ms).toLocaleString();

export default function ScheduleSettings() {
    const { rows, history, error } = useSchedules();
    const [type, setType] = useState<ScanType>("quick");
    const [path, setPath] = useState("");
    const [time, setTime] = useState("09:00");
    const [monthDay, setMonthDay] = useState(1);
    const [day, setDay] = useState(-1);
    const [remove, setRemove] = useState("");
    const [problem, setProblem] = useState("");

    async function choose() {
        try {
            const folder = await open({ directory: true, multiple: false, title: "Choose scheduled scan folder" });
            if (folder) setPath(folder);
            setProblem("");
        } catch (reason) { setProblem(String(reason)); }
    }

    return <Panel className="space-y-4 text-sm">
        <h2 className="flex items-center gap-3 text-lg font-semibold"><CalendarClock className="text-accent" size={22} />Scheduled scans</h2>
        <p className="text-muted">Soap uses local time while open. After sleep or reopening, only the latest missed run per schedule is queued. Scans run one at a time using your current scanner settings.</p>
        <div className="flex flex-wrap items-center gap-3">
            <select aria-label="Scan type" className={field} value={type} onChange={e => setType(e.target.value as ScanType)}>
                <option value="quick">Quick scan</option><option value="full">Full scan</option><option value="custom">Custom folder</option>
            </select>
            <select aria-label="Repeat" className={field} value={day} onChange={e => setDay(Number(e.target.value))}>
                <option value={-2}>Monthly</option>
                {days.map((name, i) => <option key={name} value={i - 1}>{name}</option>)}
            </select>
            {day === -2 && <select aria-label="Day of month" className={field} value={monthDay} onChange={e => setMonthDay(Number(e.target.value))}>
                <option value={0}>Last day</option>
                {Array.from({length:31}, (_,i) => <option key={i} value={i+1}>Day {i+1}</option>)}
            </select>}
            <input aria-label="Local start time" className={field} type="time" value={time} onChange={e => setTime(e.target.value)} />
            {type === "custom" && <button className={field} onClick={choose}>Choose folder</button>}
            <button className="rounded-lg bg-accent px-4 py-2 font-semibold text-zinc-950 disabled:opacity-50"
                disabled={!time || (type === "custom" && !path)}
                onClick={() => void addSchedule({ type, time, day, ...(day === -2 ? {monthDay} : {}), path: type === "custom" ? path : "" })}>Add schedule</button>
        </div>
        {day === -2 && monthDay > 28 && <p>Months without day {monthDay} are skipped. Choose Last day to run every month.</p>}
        {type === "custom" && <p className="break-all">{path || "Choose a folder to schedule."}</p>}
        {(error || problem) && <p role="alert" className="text-red-400">{problem || error}</p>}
        {!rows.length && <p className="text-muted">No scheduled scans.</p>}
        {rows.map(row => {
            const next = nextRun(row);
            return <div key={row.id} className="flex flex-wrap items-center gap-4 border-t border-border pt-4">
                <div className="min-w-0 flex-1">
                    <strong className="capitalize">{row.type} scan</strong> · {row.day === -2 ? (row.monthDay ? "Monthly · day " + row.monthDay : "Monthly · last day") : days[row.day + 1]} at {row.time}
                    {row.path && <p className="break-all text-muted">{row.path}</p>}
                    <p className="text-xs text-muted">{next === null ? "Disabled" : next <= Date.now() ? "Queued" : "Next · " + date(next)}</p>
                </div>
                <label><input type="checkbox" checked={row.enabled} onChange={e => void updateSchedule(row.id, e.target.checked)} /> Enabled</label>
                {remove === row.id ? <>
                    <button className="text-red-400" onClick={() => void updateSchedule(row.id)}>Confirm removal</button>
                    <button onClick={() => setRemove("")}>Cancel</button>
                </> : <button className={field} onClick={() => setRemove(row.id)}>Remove</button>}
            </div>;
        })}
        <WindowsSchedule rows={rows} />
        <details className="border-t border-border pt-4">
            <summary className="cursor-pointer">Scheduled activity ({history.length} of 50)</summary>
            <p className="my-2 text-muted">Use Scan for live controls and History for saved reports. Disabling a schedule leaves any active scan running.</p>
            {history.map(run => <div key={run.id} className="mt-2 rounded-lg bg-background p-3">
                <strong className="capitalize">{run.type} · {run.status}</strong>
                <p className="text-muted">Due {date(run.slot)} · Started {date(run.started)}</p>
                {run.detail && <p className="break-words text-amber-400">{run.detail}</p>}
            </div>)}
        </details>
    </Panel>;
}
