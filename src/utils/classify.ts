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

export function classify(item: Detection): string {
    if (item.category === "test") return "Test file";
    if (item.source === "YARA-X") return "Local rule match";
    const tokens = evidence(item).filter(([source]) => source !== "YARA-X").map(([, name]) => name).join(" ").toLowerCase().split(/[^a-z0-9]+/);
    return rules.find(([, rule]) => tokens.some((token) => rule.test(token)))?.[0] ?? "Unclassified";
}

export function engines(source: string): string[] {
    return source.split(" + ").map((value) => value === "Soap SHA-256" ? "SHA-256" : value);
}

export function evidence(item: Detection) {
    const labels = engines(item.source);
    const names = item.name.split(" / ");
    if (names.length === labels.length) return labels.map((label, i) => [label, names[i]]);
    return [[item.source, item.name]];
}
