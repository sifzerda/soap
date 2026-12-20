export type Exclusion = { kind: "file" | "folder" | "extension"; value: string };
export const MAX_RULES = 256;

export function normalizeRule({kind, value}: Exclusion): Exclusion {
    if (kind === "extension") {
        const ext = value.trim().replace(/^\./, "");
        if (!/^[a-zA-Z0-9][a-zA-Z0-9_+-]{0,31}$/.test(ext))
            throw Error("Enter one extension such as .log without wildcards.");
        return {kind, value: ext.toLowerCase()};
    }
    if (kind !== "file" && kind !== "folder") throw Error("Unknown exclusion type.");
    let path = value.replace(/[/]/g, "\\").replace(/^\\\\\?\\UNC\\/i, "\\\\").replace(/^\\\\\?\\/, "");
    path = path.replace(/\\+$/, "");
    if (!/^(?:[a-z]:\\|\\\\[^\\]+\\[^\\]+\\)[^\\]/i.test(path) ||
        /[?*\0]/.test(path) || path.split("\\").some(p => p === "." || p === "..") ||
        new TextEncoder().encode(path).length > 32767)
        throw Error("Select a file or folder below the drive or share root.");
    return {kind, value: path};
}

export function addRule(rules: Exclusion[], input: Exclusion) {
    const rule = normalizeRule(input);
    if (rules.some(r => r.kind === rule.kind && r.value.toLowerCase() === rule.value.toLowerCase()))
        throw Error("That exclusion already exists.");
    if (rules.length >= MAX_RULES) throw Error("Remove an exclusion before adding another.");
    return [...rules, rule];
}

export function restoreRules(data: unknown): Exclusion[] {
    if (!Array.isArray(data)) return [];
    let result: Exclusion[] = [];
    for (const item of data.slice(0, MAX_RULES)) {
        try { result = addRule(result, item); } catch { /* Ignore malformed or repeated saved entries. */ }
    }
    return result;
}
