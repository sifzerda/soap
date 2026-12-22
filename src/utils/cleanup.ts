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

export function filterCandidates(items: Candidate[], query: string) {
    const term = query.trim().toLowerCase();
    return term ? items.filter(item => item.name.toLowerCase().includes(term)) : items;
}

export function selectedIndices(items: Candidate[], selected: Set<string>) {
    const indices: number[] = [];
    if (selected.size) {
        for (let i = 0; i < items.length; i++) {
            if (selected.has(items[i].name)) indices.push(i);
        }
    }
    return indices;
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
