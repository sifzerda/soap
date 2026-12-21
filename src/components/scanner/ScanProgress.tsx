import ResourceStats from "./ResourceStats";
import EngineStatistics from "./EngineStatistics";
import { memo } from "react";
import useClamAVStore from "../../store/useClamAVStore";
import DetectionResults from "./DetectionResults";
import {
    ScanLine, Square, CheckCircle2, CircleX, AlertTriangle,
    RotateCcw, Pause, Play, Files, Folder, HardDrive,
    Gauge, Clock, SkipForward, Fingerprint, Bug, Database, type LucideIcon,
} from "lucide-react";

import Panel from "../ui/Panel";
import ScanErrors from "./ScanErrors";

import useScanStore from "../../store/useScanStore";

import { formatTime } from "../../utils/formatTime";
import { formatBytes } from "../../utils/formatBytes";

export default function ScanProgress() {
    const status = useScanStore((state) => state.status);
    const cancelling = useScanStore((state) => state.cancelling);
    const controlling = useScanStore((state) => state.controlling);
    const activeScan = useScanStore((state) => state.activeScan);
    const explorerPath = useScanStore((state) => state.explorerPath);

    const cancelScan = useScanStore((state) => state.cancelScan);
    const pauseScan = useScanStore((state) => state.pauseScan);
    const resumeScan = useScanStore((state) => state.resumeScan);
    const resetScan = useScanStore((state) => state.resetScan);

    const starting = useClamAVStore((s) => s.status?.starting);
    const scanning = status === "scanning";
    const paused = status === "paused";
    const completed = status === "completed";
    const cancelled = status === "cancelled";
    const failed = status === "failed";
    const running = scanning || paused;

    return (
        <Panel>
            <div className="flex items-center gap-5">
                <div className="rounded-xl bg-background p-4">
                    {scanning && <ScanLine size={32} className="animate-pulse text-accent" />}
                    {paused && <Pause size={32} className="text-amber-400" />}
                    {completed && <CheckCircle2 size={32} className="text-emerald-400" />}
                    {cancelled && <CircleX size={32} className="text-amber-400" />}
                    {failed && <AlertTriangle size={32} className="text-red-400" />}
                </div>

                <div className="flex-1">
                    <h2 className="text-xl font-semibold capitalize">
                        {explorerPath ? "Explorer" : activeScan} Scan
                    </h2>
                    {explorerPath && <p className="selectable break-all text-sm text-muted"><bdi>{explorerPath}</bdi></p>}

                    <p className="mt-1 text-sm text-muted">
                        {cancelling && "Stopping scan..."}
                        {!cancelling && scanning && (starting ? "Starting ClamAV and loading definitions…" : "Scanning files and checking signatures...")}
                        {!cancelling && paused && "Scan paused"}
                        {completed && "Scan completed"}
                        {cancelled && "Scan cancelled"}
                        {failed && "Scan failed"}
                    </p>
                </div>

                {running ? (
                    <div className="flex gap-3">
                        <button
                            onClick={paused ? resumeScan : pauseScan}
                            disabled={cancelling || controlling}
                            className="flex items-center gap-2 rounded-lg border border-border bg-hover px-4 py-3 text-sm hover:text-accent"
                        >
                            {paused ? <Play size={16} /> : <Pause size={16} />}

                            {paused ? "Resume" : "Pause"}
                        </button>

                        <button
                            onClick={cancelScan}
                            disabled={cancelling}
                            className="flex items-center gap-2 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 hover:bg-red-400/20"
                        >
                            <Square size={16} />
                            Cancel
                        </button>
                    </div>
                ) : (
                    <button
                        onClick={resetScan}
                        className="flex items-center gap-2 rounded-lg bg-hover px-5 py-3 text-sm hover:text-accent"
                    >
                        <RotateCcw size={16} />
                        New Scan
                    </button>
                )}
            </div>

            <div className="mt-7 h-1.5 overflow-hidden rounded-full bg-background">
                {running && (
                    <div
                        className={`scan-progress h-full w-1/3 rounded-full ${paused ? "bg-amber-400" : "bg-accent"
                            }`}
                        style={{ animationPlayState: paused ? "paused" : "running" }}
                    />
                )}

                {completed && (
                    <div className="h-full w-full bg-emerald-400" />
                )}
            </div>

            <ScanDetails running={running} failed={failed} />

            <p className="mt-6 text-xs text-amber-400">
                Review engine coverage and skipped files before relying on this report.
            </p>
        </Panel>
    );
}

type StatisticProps = {
    label: string;
    value: number;
    icon: LucideIcon;
    format?: (value: number) => string;
};

const Statistic = memo(function Statistic({ label, value, icon: Icon, format }: StatisticProps) {
    return (
        <div className="rounded-xl border border-border bg-background p-5">
            <div className="mb-3 flex items-center justify-between">
                <p className="text-xs text-muted">{label}</p>
                <Icon size={17} className="text-accent" />
            </div>
            <p className="text-xl font-semibold tabular-nums">{format ? format(value) : value.toLocaleString()}</p>
        </div>
    );
});

const ScanDetails = memo(function ScanDetails({ running, failed }: { running: boolean; failed: boolean }) {
    const scanStatus = useScanStore((state) => state.status);
    const progress = useScanStore((state) => state.progress);
    const startedAt = useScanStore((state) => state.startedAt);
    const completedAt = useScanStore((state) => state.completedAt);
    const throughput = progress.elapsedMs > 0
        ? formatBytes(progress.detection.bytesHashed * 1000 / progress.elapsedMs) + "/s"
        : "—";

    return (
        <>
            {!running && !failed && progress.files === 0 && ((progress.excludedFiles ?? 0) + (progress.excludedFolders ?? 0) > 0) && (
                <p className="mt-4 text-sm text-amber-400" role="status">
                    No files were scanned. Review exclusions in Settings before scanning again.
                </p>
            )}
            <div className="mt-7 grid grid-cols-3 gap-4">
                <Statistic icon={Files} label="Files included" value={progress.files} />
                <Statistic icon={Folder} label="Directories" value={progress.directories} />
                <Statistic icon={HardDrive} label="Total size" value={progress.totalBytes} format={formatBytes} />
                <Statistic icon={Gauge} label="Included/sec" value={progress.filesPerSecond} />
                <Statistic icon={Clock} label="Active duration" value={progress.elapsedMs} format={formatTime} />
                <Statistic icon={SkipForward} label="Skipped entries" value={progress.skipped} />
                <Statistic icon={Fingerprint} label="Files hashed" value={progress.detection.hashed} />
                <Statistic icon={Database} label="Data hashed" value={progress.detection.bytesHashed} format={formatBytes} />
                <Statistic icon={Bug} label="Non-test matches" value={progress.detection.malwareCount} />
            </div>

            <p className="mt-3 text-right text-xs tabular-nums text-muted">
                Excluded by rule · {progress.excludedFiles ?? 0} files · {progress.excludedFolders ?? 0} folders<br />
                Average hashing throughput · {throughput}
            </p>

            {running && (
                <div className="mt-6">
                    <div className="mb-2 flex justify-between text-xs text-muted">
                        <span>Recently enumerated path</span>

                        <span>
                            {progress.errors.toLocaleString()} errors
                        </span>
                    </div>

                    <p
                        title={progress.currentFile}
                        className="selectable truncate rounded-lg bg-background px-4 py-3 font-mono text-xs text-zinc-400"
                    >
                        {progress.currentFile || "Preparing scan..."}
                    </p>
                </div>
            )}

            <ResourceStats stats={progress.resources} live={running && scanStatus === "scanning"} />
            <EngineStatistics detection={progress.detection} />
            {!running && (
                <>
                    <div className="mt-6 space-y-3 border-t border-border pt-6">
                        <h3 className="mb-4 font-medium">
                            Scan summary
                        </h3>

                        <div className="flex justify-between text-sm">
                            <span className="text-muted">Started</span>

                            <span>
                                {startedAt ? new Date(startedAt).toLocaleString() : "—"}
                            </span>
                        </div>

                        <div className="flex justify-between text-sm">
                            <span className="text-muted">Finished</span>

                            <span>
                                {completedAt ? new Date(completedAt).toLocaleString() : "—"}
                            </span>
                        </div>

                        <div className="flex justify-between text-sm">
                            <span className="text-muted">Filesystem errors</span>

                            <span>{progress.errors.toLocaleString()}</span>
                        </div>

                        <div className="flex justify-between text-sm">
                            <span className="text-muted">Detection engine</span>
                            <span>{["SHA-256", progress.detection.clamav?.scanned && "ClamAV", progress.detection.yara?.scanned && "YARA-X"].filter(Boolean).join(" + ")}</span>
                        </div>

                        <div className="flex justify-between text-sm">
                            <span className="text-muted">Oversized files excluded</span>
                            <span>{progress.detection.oversized.toLocaleString()}</span>
                        </div>

                        <div className="flex justify-between text-sm">
                            <span className="text-muted">Hashing errors</span>
                            <span>{progress.detection.hashErrors.toLocaleString()}</span>
                        </div>
                    </div>

                    {!failed && <DetectionResults detection={progress.detection} />}
                    <ScanErrors errors={progress.errorDetails} total={progress.errors} />
                </>
            )}
        </>
    );
});
