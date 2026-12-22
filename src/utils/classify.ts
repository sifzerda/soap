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
    if (item.source.includes("YARA-X") && pairs.length === 1) return "Unclassified";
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
export function prepareFindings(items: Detection[], fingerprint?: string) {
    const groups = new Set<string>();
    const records = items.map((item, index) => {
        const sources = engines(item.source);
        const pairs = evidence(item, sources);
        const group = classify(item, pairs);
        groups.add(group);
        const fields = [item.name, item.path, item.hash, group, item.source].map(value => value.toLowerCase());
        return { item, index, group, sources, pairs, fields, rating: assess(item, group, sources), key: reviewKey(item, fingerprint) };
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

export const severities = ["High", "Moderate", "Review", "Test"] as const;
export const confidences = ["Exact signature", "Engine match", "Limited", "Test"] as const;
export const decisions = ["Needs review", "Suspected false positive", "Reviewed"] as const;
export type Decision = typeof decisions[number];
export type Reviews = Record<string, Decision>;

export function assess(item: Detection, group = classify(item), sources = engines(item.source)) {
    if (item.category === "test") return {
        severity: "Test", confidence: "Test", reason: "The scanner recorded this as a test signature. See each engine result below."
    };
    const exact = sources.includes("SHA-256");
    const antivirus = sources.includes("ClamAV");
    const label = evidence(item, sources).find(([engine]) => engine === "ClamAV")?.[1];
    const heuristic = !exact && antivirus && (!label || /(?:^|[^a-z0-9])(?:heuristics?|heur|suspicious)(?:$|[^a-z0-9])/i.test(label));
    if (!exact && (!antivirus || heuristic)) return {
        severity: "Review", confidence: "Limited",
        reason: heuristic ? "Heuristic or ambiguous antivirus evidence needs manual review." :
            "A local or unrecognised rule can match legitimate content. Its name alone does not establish a threat family."
    };
    const high = ["Ransomware", "Trojan", "Worm", "Spyware", "Virus"].includes(group);
    return {
        severity: high ? "High" : "Moderate",
        confidence: exact ? "Exact signature" : "Engine match",
        reason: (exact ? "The recorded digest matched a built-in signature." : "ClamAV reported a signature match.") +
            (high ? " The signature label suggests a potentially harmful family." : " Review the signature and file context before acting.")
    };
}

export function reviewKey(item: Detection, fingerprint?: string) {
    const local = engines(item.source).includes("YARA-X");
    if (!/^[a-f0-9]{64}$/i.test(item.hash) || (local && !/^[a-f0-9]{64}$/i.test(fingerprint ?? ""))) return "";
    return JSON.stringify([item.hash.toLowerCase(), item.category, item.source, item.name, local ? fingerprint : ""]);
}

export function reviewedFindings(records: ReturnType<typeof prepareFindings>["records"],
    severity: string, confidence: string, decision: string, reviews: Reviews) {
    if (!severity && !confidence && !decision) return records;
    return records.filter(row => (!severity || row.rating.severity === severity) &&
        (!confidence || row.rating.confidence === confidence) &&
        (!decision || (reviews[row.key] ?? decisions[0]) === decision));
}

export function updateReviews(current: Reviews, key: string, decision: Decision): Reviews {
    if (!key || !decisions.includes(decision)) throw Error("Invalid review.");
    const copy = { ...current };
    delete copy[key];
    if (decision !== decisions[0]) copy[key] = decision;
    return copy;
}
