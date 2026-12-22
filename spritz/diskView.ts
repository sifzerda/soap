type FileRow = [number, string];
export type DiskReport = {
    summary: { folder: string; bytes: number; files: number; skipped: number; partial: boolean };
    groups: Record<string, [number, number]>;
    largest: FileRow[];
    by_type: Record<string, FileRow[]>;
    folders: [number,string,number][];
    folder_count: number;
    direct: [number,number];
};

export function share(size:number,total:number) {
    if (!total || !size) return "0%";
    const value = 100 * size / total;
    return value < 0.1 ? "<0.1%" : Number(value.toFixed(1)) + "%";
}

export function visibleRows(report:DiskReport, folders:boolean, category:string, query:string, order:string) {
    const source: [number,string,number?][] = folders ? report.folders
        : category ? report.by_type[category] ?? [] : report.largest;
    const term = query.trim().toLowerCase();
    const rows = source.filter(([,path])=>path.toLowerCase().includes(term));
    if (order === "name") rows.sort((a,b)=>a[1].localeCompare(b[1],undefined,{numeric:true}));
    if (order === "count" && folders) rows.sort((a,b)=>(b[2]??0)-(a[2]??0));
    return rows;
}
