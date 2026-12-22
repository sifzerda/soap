export interface Cache {
    id: string;
    browser: string;
    profile: string;
    kind: string;
    running: boolean | null;
}

export function filterCaches(rows:Cache[],query:string,kind:string) {
    const term = query.trim().toLowerCase();
    return rows.filter(row=>(!kind || row.kind===kind) &&
        [row.browser,row.profile].some(field=>field.toLowerCase().includes(term)));
}
