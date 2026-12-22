export interface StartupItem {
    name: string;
    source: string;
    path: string | null;
    publisher: string | null;
    state: "Found" | "Missing" | "Unknown";
}

export function filterStartup(items: StartupItem[], query: string, state: string) {
    const term = query.trim().toLowerCase();
    return items.filter(row => (!state || row.state === state) &&
        [row.name, row.path, row.publisher, row.source].some(field => field?.toLowerCase().includes(term)));
}
