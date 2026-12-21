import ArchiveCoverage from "./ArchiveCoverage";
import type { DetectionStats } from "../../types/scanner";

export default function EngineStatistics({ detection }: { detection: DetectionStats }) {
    const yara = detection.yara;
    const engine = detection.clamav;
    if (!engine) return null;

    const missed = Math.max(0, detection.hashed - engine.scanned);
    const warning = engine.enabled && (!engine.available || missed > 0 || engine.limited > 0 || engine.errors > 0);
    const label = !engine.enabled ? "Disabled" : engine.available ? "Enabled" : "Unavailable";
    const metrics = [
        ["Hashed", detection.hashed], ["ClamAV verdicts", engine.scanned],
        ["ClamAV matches", engine.matches], ["Stream exclusions", engine.excluded],
        ["Inspection limits", engine.limited], ["Engine errors", engine.errors],
    ] as const;

    return (
        <section className="mt-6 rounded-xl border border-border bg-background p-5">
            <div className="flex items-center justify-between">
                <h3 className="font-semibold">Engine coverage</h3>
                <span className={warning ? "text-amber-400" : "text-muted"}>ClamAV · {label}</span>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-4">
                {metrics.map(([name, value]) => (
                    <div key={name}>
                        <dt className="text-xs text-muted">{name}</dt>
                        <dd className="mt-1 font-semibold tabular-nums">{value.toLocaleString()}</dd>
                    </div>
                ))}
            </dl>
            {warning && (
                <div className="mt-4 break-words text-sm text-amber-400">
                    <p>Incomplete ClamAV coverage. Hashed files without a verdict: {missed.toLocaleString()}.</p>
                    {engine.lastError && <p className="selectable mt-1">{engine.lastError}</p>}
                </div>
            )}
            <ArchiveCoverage data={detection.archives} />
            {yara && (
                <div className="mt-5 border-t border-border pt-4 text-sm">
                    <div className="flex flex-wrap justify-between gap-2">
                        <strong>YARA-X</strong>
                        <span className="text-muted">{!yara.enabled ? "Disabled" : yara.demo ? "Demo · test only" : yara.rules + " local rules"}</span>
                    </div>
                    {yara.enabled && (
                        <>
                            <p className="mt-3">{yara.scanned.toLocaleString()} checked · {yara.matchedFiles.toLocaleString()} matched · {yara.excluded.toLocaleString()} over 8 MiB · {yara.errors.toLocaleString()} errors</p>
                            <p className="selectable mt-2 break-all font-mono text-xs text-muted">Rule set SHA-256 · {yara.fingerprint}</p>
                            {!!(yara.errors || yara.excluded) && <p className="mt-2 text-amber-400">Partial YARA-X coverage. {yara.lastError}</p>}
                        </>
                    )}
                </div>
            )}
        </section>
    );
}
