import { MoveAction } from "../MoveAction";
import { useMemo, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import type { DetectionStats } from "../../types/scanner";
import useReviews from "../../store/useReviews";
import { prepareFindings, filterFindings, reviewedFindings, decisions, severities, confidences, type Decision } from "../../utils/classify";
import { formatBytes } from "../../utils/formatBytes";

const field = "rounded-lg border border-border bg-background p-2.5 text-sm";
const badge = "rounded-md bg-accent/10 px-2 py-1 text-xs text-accent";

export default function DetectionResults({ detection, scanId }: { detection: DetectionStats, scanId?: number }) {
    const [query, setQuery] = useState("");
    const [kind, setKind] = useState("");
    const [engine, setEngine] = useState("");
    const [severity, setSeverity] = useState("");
    const [confidence, setConfidence] = useState("");
    const [decision, setDecision] = useState("");
    const [reviewError, setReviewError] = useState("");
    const { reviews, mark } = useReviews();
    const [limit, setLimit] = useState(25);
    const { records, groups } = useMemo(() => prepareFindings(detection.detections, detection.yara?.fingerprint), [detection.detections, detection.yara?.fingerprint]);
    const matches = useMemo(() => filterFindings(records, query, kind, engine), [records, query, kind, engine]);
    const results = useMemo(() => reviewedFindings(matches, severity, confidence, decision, reviews),
        [matches, severity, confidence, decision, reviews]);
    const total = detection.malwareCount + detection.testCount;

    return (
        <section className="mt-5 border-t border-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">Detection results</h3>
                <span className="text-sm text-muted">{detection.malwareCount} non-test matches · {detection.testCount} test files</span>
            </div>
            {!total ? (
                <p className="mt-4 rounded-lg bg-background p-4 text-sm text-muted">
                    {detection.hashed ? "No matches in completed checks. Review coverage and skipped files." : "No files were checked."}
                </p>
            ) : (
                <>
                    <p className="mt-2 text-xs leading-5 text-muted">Severity estimates review priority from signature labels. Confidence describes the evidence source. A saved path may have changed.</p>
                    {total > records.length && <p className="mt-2 text-sm text-amber-400">Only {records.length} of {total} matches have stored details.</p>}
                    <div className="mt-4 flex flex-wrap gap-2">
                        <label className={field + " flex min-w-48 flex-1 items-center gap-2"}>
                            <Search size={16} className="text-muted" />
                            <input type="search" aria-label="Search detections" className="min-w-0 flex-1 outline-none" placeholder="Path, signature or SHA-256" value={query}
                                onChange={(e) => { setQuery(e.target.value); setLimit(25); }} />
                        </label>
                        <select aria-label="Classification" className={field} value={kind} onChange={(e) => { setKind(e.target.value); setLimit(25); }}>
                            <option value="">All classifications</option>
                            {groups.map((group) => <option key={group}>{group}</option>)}
                        </select>
                        <select aria-label="Engine" className={field} value={engine} onChange={(e) => { setEngine(e.target.value); setLimit(25); }}>
                            <option value="">All engines</option><option>YARA-X</option><option>ClamAV</option><option>SHA-256</option>
                        </select>
                        {([
                            ["Severity", severity, setSeverity, severities],
                            ["Confidence", confidence, setConfidence, confidences],
                            ["Review status", decision, setDecision, decisions],
                        ] as const).map(([label, value, change, options]) =>
                            <select key={label} aria-label={label} className={field} value={value}
                                onChange={e => { change(e.target.value); setLimit(25); }}>
                                <option value="">{label} · All</option>
                                {options.map(option => <option key={option}>{option}</option>)}
                            </select>)}
                        {(query || kind || engine || severity || confidence || decision) &&
                            <button className={field} onClick={() => {
                                setQuery(""); setKind(""); setEngine(""); setSeverity(""); setConfidence(""); setDecision(""); setLimit(25);
                            }}>Reset filters</button>}
                    </div>
                    {reviewError && <p role="alert" className="mt-2 text-amber-400">{reviewError}</p>}
                    <p className="my-3 text-xs text-muted" aria-live="polite">{results.length} of {records.length} stored findings</p>
                    {results.slice(0, limit).map(({ item, group, sources, pairs, index, key, rating }) => (
                        <details key={JSON.stringify([scanId, index, item.path, key])} className="group mb-2 overflow-hidden rounded-lg border border-border bg-background">
                            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 hover:bg-hover">
                                <div className="min-w-0 flex-1">
                                    <div className="mb-2 flex flex-wrap items-center gap-2">
                                        <strong className={item.category === "test" ? "text-sm text-muted" : "text-sm text-amber-400"}>{group}</strong>
                                        <span className={rating.severity === "High" ? "text-xs text-red-400" : "text-xs text-muted"}>{rating.severity} · {rating.confidence}</span>
                                        {reviews[key] && <span className={badge}>{reviews[key]}</span>}
                                        {sources.map((source) => <span key={source} className={badge}>{source}</span>)}
                                    </div>
                                    <p className="truncate text-sm">{item.path.split(/[\\/]/).pop()}</p>
                                    <p className="truncate text-xs text-muted">{item.name}</p>
                                </div>
                                <ChevronDown size={17} className="group-open:rotate-180" />
                            </summary>
                            <div className="selectable space-y-3 break-all border-t border-border p-4 text-sm">
                                <p>{rating.reason}</p>
                                {key ? <div className="space-y-2">
                                    <label>My review
                                        <select className={field + " ml-2"} value={reviews[key] ?? decisions[0]}
                                            onChange={e => {
                                                try { mark(key, e.target.value as Decision); setReviewError(""); }
                                                catch { setReviewError("Review could not be saved. Check local storage."); }
                                            }}>
                                            {decisions.map(value => <option key={value}>{value}</option>)}
                                        </select>
                                    </label>
                                    <p className="text-xs text-muted">Applies locally to matching content and signatures across reports. Scans, counts and quarantine are unchanged.</p>
                                </div> : <p className="text-xs text-muted">This record lacks a complete fingerprint for saved reviews.</p>}
                                {pairs.map(([source, name]) => <p key={source}><span className="block text-xs text-muted">{source} signature</span>{name}</p>)}
                                <p><span className="block text-xs text-muted">Recorded path · {formatBytes(item.size)}</span>{item.path}</p>
                                <p className="font-mono text-xs"><span className="block text-muted">SHA-256</span>{item.hash}</p>
                                {scanId !== undefined && <MoveAction key={scanId} request={{ id: scanId, index }} path={item.path} />}
                            </div>
                        </details>
                    ))}
                    {limit < results.length && <button className={field} onClick={() => setLimit(limit + 25)}>Show 25 more</button>}
                </>
            )}
        </section>
    );
}
