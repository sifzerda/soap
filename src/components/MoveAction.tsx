import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

type Props = { path: string; request: { id: number; index: number } | { id: string }; refresh?: () => void };
const button = "rounded-lg border border-border px-3 py-2 text-sm hover:bg-hover disabled:opacity-50";

export function MoveAction({ path, request, refresh }: Props) {
    const [state, setState] = useState<"idle" | "confirm" | "busy" | "revealing" | "done">("idle");
    const [error, setError] = useState("");
    const restore = typeof request.id === "string";
    const label = restore ? "Restore" : "Quarantine";

    async function reveal() {
        if (!("index" in request)) return;
        setError("");
        setState("revealing");
        try {
            await invoke("reveal_finding", request);
        } catch (reason) {
            setError(String(reason));
        } finally {
            setState("idle");
        }
    }

    async function move() {
        setState("busy");
        setError("");
        try {
            await invoke(restore ? "restore_file" : "quarantine_file", request);
            setState("done");
            refresh?.();
        } catch (reason) {
            setError(String(reason));
            setState("idle");
        }
    }

    if (state === "done") return <p role="status">{restore ? "Restored to the original folder." : "Moved to Quarantine."}</p>;
    return <div className="space-y-2">
        {error && <p role="alert" className="text-red-400">{error}</p>}
        {state === "idle" || state === "revealing" ?
            <div className="flex flex-wrap gap-2">
                <button disabled={state === "revealing"} className={button} onClick={() => { setError(""); setState("confirm"); }}>{label}</button>
                {!restore && <button disabled={state === "revealing"} className={button} onClick={reveal}>
                    {state === "revealing" ? "Locating…" : "Show in Explorer"}
                </button>}
            </div> :
            <div className="space-y-2 rounded-lg border border-amber-500/40 p-3">
                <p className="text-amber-400">{restore ? "Only restore files you trust. This returns the file to its original location." : "Move this file out of its current folder? A detection can be a false positive."}</p>
                <p className="break-all"><bdi>{path}</bdi></p>
                <button disabled={state === "busy"} className={button} onClick={move}>{state === "busy" ? "Verifying…" : "Confirm " + label.toLowerCase()}</button>
                <button disabled={state === "busy"} className="ml-4" onClick={() => setState("idle")}>Cancel</button>
            </div>}
    </div>;
}
