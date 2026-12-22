export interface Candidate { name: string; bytes: number; ageDays: number }
export interface Preview {
    token: string;
    folder: string;
    examined: number;
    skipped: number;
    errors: number;
    limited: boolean;
    items: Candidate[];
}

export function summarize(items: Candidate[], query: string, selected: Set<string>) {
    const term = query.trim().toLowerCase();
    const visible = term ? items.filter(item => item.name.toLowerCase().includes(term)) : items;
    let total = 0, selectedBytes = 0, count = 0;
    for (const item of items) {
        total += item.bytes;
        if (selected.has(item.name)) {
            selectedBytes += item.bytes;
            count++;
        }
    }
    return { visible, total, selectedBytes, count };
}

export function selectedIndices(items: Candidate[], selected: Set<string>) {
    return items.flatMap((item, i) => selected.has(item.name) ? [i] : []);
}

export function confirmationText(count: number) {
    return "RECYCLE " + count;
}

export function displayedSummary(rows: Pick<Candidate,"name"|"bytes">[], selected:Set<string>, count:number) {
    let bytes=0, displayedSelected=0;
    for (const row of rows) {
        bytes+=row.bytes;
        if (selected.has(row.name)) displayedSelected++;
    }
    return {bytes,hidden:Math.max(0,count-displayedSelected)};
}
