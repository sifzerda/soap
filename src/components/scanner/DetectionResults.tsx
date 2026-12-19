// src/components/scanner/DetectionResults.tsx

import { Bug, FlaskConical, ShieldAlert, FileSearch } from "lucide-react";

import type { DetectionStats } from "../../types/scanner";
import { formatBytes } from "../../utils/formatBytes";

interface DetectionResultsProps {
    detection: DetectionStats;
}

export default function DetectionResults({ detection }: DetectionResultsProps) {
    const { detections, malwareCount, testCount } = detection;

    const total = malwareCount + testCount;

    return (
        <section className="mt-6 border-t border-border pt-6">
            <div className="mb-5 flex items-center justify-between">
                <h3 className="font-semibold">
                    Detection results
                </h3>

                <span className="text-xs text-muted">
                    {detection.clamav?.scanned ? "SHA-256 + ClamAV" : "SHA-256"}
                </span>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-sm text-muted">
                            Malware matches
                        </span>

                        <Bug size={20} className="text-red-400" />
                    </div>

                    <p className="mt-3 text-2xl font-semibold text-red-400">
                        {malwareCount.toLocaleString()}
                    </p>
                </div>

                <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-5">
                    <div className="flex items-center justify-between">
                        <span className="text-sm text-muted">
                            Test files
                        </span>

                        <FlaskConical size={20} className="text-amber-400" />
                    </div>

                    <p className="mt-3 text-2xl font-semibold text-amber-400">
                        {testCount.toLocaleString()}
                    </p>
                </div>
            </div>

            {total === 0 ? (
                <div className="flex items-center gap-4 rounded-lg border border-border bg-background p-5">
                    <FileSearch size={26} className="shrink-0 text-muted" />

                    <div>
                        <p className="text-sm font-medium">
                            {detection.hashed ? "No matches in completed checks" : "No files checked"}
                        </p>

                        <p className="mt-1 text-xs text-muted">
                            Review coverage, skipped files and errors for this scan.
                        </p>
                    </div>
                </div>
            ) : (
                <div className="space-y-3">
                    {detections.map((item, index) => {
                        const malware = item.category === "malware";

                        return (
                            <div
                                key={`${item.path}-${index}`}
                                className={`rounded-xl border p-5 ${
                                    malware
                                        ? "border-red-400/30 bg-red-400/5"
                                        : "border-amber-400/30 bg-amber-400/5"
                                }`}
                            >
                                <div className="mb-4 flex items-center gap-3">
                                    {malware ? (
                                        <ShieldAlert size={22} className="text-red-400" />
                                    ) : (
                                        <FlaskConical size={22} className="text-amber-400" />
                                    )}

                                    <h4 className="font-semibold">
                                        {item.name}
                                    </h4>
                                </div>

                                <div className="space-y-3 text-xs">
                                    <div>
                                        <p className="mb-1 text-muted">Location</p>

                                        <p className="selectable break-all font-mono">
                                            {item.path}
                                        </p>
                                    </div>

                                    <div>
                                        <p className="mb-1 text-muted">SHA-256</p>

                                        <p className="selectable break-all font-mono">
                                            {item.hash}
                                        </p>
                                    </div>

                                    <div className="flex justify-between gap-4">
                                        <span className="text-muted">
                                            {item.source}
                                        </span>

                                        <span>
                                            {formatBytes(item.size)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    {total > detections.length && (
                        <p className="text-xs text-muted">
                            Showing the first {detections.length} of {total} matches.
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}