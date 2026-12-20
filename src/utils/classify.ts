import type { Detection } from "../types/scanner";

const rules: [string, RegExp][] = [
    ["Potentially unwanted", /^(pua|pup|unwanted)$/],
    ["Ransomware", /^(ransom(?:ware)?|wannacry|wcry|filecoder)$/],
    ["Spyware", /^(spyware|spy|keylogger|stealer|infostealer)$/],
    ["Adware", /^adware$/],
    ["Worm", /^worm$/],
    ["Trojan", /^(trojan|troj|trj|backdoor)$/],
    ["Virus", /^(virus|vir)$/],
    ["Heuristic", /^(heuristics?|heur|suspicious)$/],
];

export function classify(item: Detection, pairs = evidence(item)): string {
    if (item.category === "test") return "Test file";
    if (item.source === "YARA-X") return "Local rule match";
    const tokens = pairs.filter(([source]) => source !== "YARA-X").map(([, name]) => name).join(" ").toLowerCase().split(/[^a-z0-9]+/);
    return rules.find(([, rule]) => tokens.some((token) => rule.test(token)))?.[0] ?? "Unclassified";
}

export function engines(source: string): string[] {
    return source.split(" + ").map((value) => value === "Soap SHA-256" ? "SHA-256" : value);
}

export function evidence(item: Detection, labels = engines(item.source)) {
    const names = item.name.split(" / ");
    if (names.length === labels.length) return labels.map((label, i) => [label, names[i]]);
    return [[item.source, item.name]];
}

// Keep the saved index for quarantine and Explorer, even after filtering.
export function prepareFindings(items: Detection[]) {
    const groups = new Set<string>();
    const records = items.map((item, index) => {
        const sources = engines(item.source);
        const pairs = evidence(item, sources);
        const group = classify(item, pairs);
        groups.add(group);
        const fields = [item.name, item.path, item.hash, group, item.source].map(value => value.toLowerCase());
        return { item, index, group, sources, pairs, fields };
    });
    return { records, groups: [...groups].sort() };
}

export function filterFindings(records: ReturnType<typeof prepareFindings>["records"], query: string, kind: string, engine: string) {
    const term = query.trim().toLowerCase();
    if (!term && !kind && !engine) return records;
    return records.filter(({ group, sources, fields }) =>
        (!kind || group === kind) && (!engine || sources.includes(engine)) &&
        (!term || fields.some(value => value.includes(term)))
    );
}
