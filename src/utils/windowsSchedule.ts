import { validPlan, nextRun, type Schedule } from "./scanSchedule.ts";

const weekdays = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const months = "January February March April May June July August September October November December"
    .split(" ").map(m => "<" + m + "/>").join("");

function calendar(row: Schedule) {
    if (row.day === -1) return "<ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay>";
    if (row.day === -2) return "<ScheduleByMonth><DaysOfMonth><Day>" + (row.monthDay || "Last")
        + "</Day></DaysOfMonth><Months>" + months + "</Months></ScheduleByMonth>";
    return "<ScheduleByWeek><WeeksInterval>1</WeeksInterval><DaysOfWeek><" + weekdays[row.day]
        + "/></DaysOfWeek></ScheduleByWeek>";
}

export function windowsTask(rows: Schedule[], exe: string, now = Date.now()) {
    if (!/^[a-z]:\\(?:[^\\/:*?"<>|%\x00-\x1f]+\\)*soap\.exe$/i.test(exe)
        || exe.split("\\").some(part => /[. ]$/.test(part))) {
        throw Error("Export requires a local release installation of Soap.exe.");
    }
    const triggers = new Set<string>();
    for (const row of rows) {
        if (!row.enabled) continue;
        const slot = nextRun({...row, cursor: now});
        if (slot === null || !Number.isFinite(slot)) throw Error("Check the saved schedule.");
        const d = new Date(slot);
        const day = [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,"0")).join("-");
        triggers.add("<CalendarTrigger><StartBoundary>" + day + "T" + row.time
            + ":00</StartBoundary>" + calendar(row) + "</CalendarTrigger>");
    }
    if (!triggers.size || triggers.size > 48) throw Error("Export requires 1 to 48 distinct enabled triggers.");
    return `<?xml version="1.0" encoding="UTF-8"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Open Soap to check due scans. Replace this task after schedule changes.</Description></RegistrationInfo>
  <Triggers>${[...triggers].join("\n")}</Triggers>
  <Principals><Principal id="User"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <WakeToRun>false</WakeToRun>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
  </Settings>
  <Actions Context="User"><Exec><Command>${exe.replace(/&/g,"&amp;")}</Command></Exec></Actions>
</Task>`;
}

export function managedTimes(rows: Schedule[]) {
    const times = new Map<string, {day:number;date:number;hour:number;minute:number}>();
    for (const row of rows) {
        if (!row.enabled) continue;
        if (!validPlan(row)) throw Error("Check your schedule settings.");
        const [hour, minute] = row.time.split(":").map(Number);
        const date = row.monthDay ?? 0;
        times.set([row.day,date,hour,minute].join("/"), {day:row.day,date,hour,minute});
    }
    if (!times.size || times.size > 48) throw Error("Enable 1 to 48 distinct trigger times.");
    return [...times.values()];
}
