export interface ReviewItem {
    firefox?: "Active" | "Disabled" | "Inactive" | "Unknown" | null;
    indicator?: string | null;
    kind: "Application" | "Extension" | "Policy";
    name: string;
    location: string;
    evidence: string[];
}
export function filterReview(rows: ReviewItem[], kind: string, query: string, listed = false, firefox = "") {
    const term = query.trim().toLowerCase();
    return rows.filter(r=>(!firefox || (firefox==="all" ? !!r.firefox : r.firefox===firefox)) && (!listed || !!r.indicator) && (!kind || r.kind===kind) &&
        [r.name,r.location,r.indicator ?? "",...r.evidence].some(v=>v.toLowerCase().includes(term)));
}
