export interface Setting {
    group: "Proxy" | "Browser" | "DNS" | "Hosts";
    scope: string;
    field: string;
    value: string;
    note: string;
    review: boolean;
}
export interface NetworkReport {
    rows: Setting[];
    skipped: number;
    limited: boolean;
}
export function changes(before:NetworkReport|null, current:NetworkReport) {
    if (!before || before.skipped || before.limited || current.skipped || current.limited) return null;
    const key = (r:Setting)=>JSON.stringify([r.group,r.scope,r.field,r.value]);
    const older=new Set(before.rows.map(key)), newer=new Set(current.rows.map(key));
    return {
        added: current.rows.filter(r=>!older.has(key(r))),
        removed: before.rows.filter(r=>!newer.has(key(r))),
    };
}
export function filterSettings(rows:Setting[], group:string, query:string, review:boolean) {
    const term=query.trim().toLowerCase();
    return rows.filter(r=>(!group || group===r.group) && (!review || r.review) &&
        [r.scope,r.field,r.value,r.note,r.group].some(v=>v.toLowerCase().includes(term)));
}
