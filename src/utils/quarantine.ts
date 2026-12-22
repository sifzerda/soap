export interface VaultItem {
    id: string;
    time: number;
    finding: { path: string; hash: string; size: number; name: string };
}
export type Action = "verify" | "restore" | "delete";
export type BatchResult = { path: string; message: string; ok: boolean };
type Send = (command: string, args: Record<string, unknown>) => Promise<unknown>;

export function confirmText(action: Action, count: number) {
    return action === "verify" ? "" : action.toUpperCase() + " " + count;
}

export async function runBatch(items: VaultItem[], action: Action, text: string, send: Send,
    stopped: () => boolean, progress: (count: number) => void) {
    if (!items.length || new Set(items.map(item => item.id)).size !== items.length ||
        !["verify", "restore", "delete"].includes(action) || text !== confirmText(action, items.length))
        throw Error("Check the selection and confirmation.");
    const results: BatchResult[] = [];
    for (const { id, finding: { hash, path } } of items) {
        if (stopped()) break;
        try {
            let message = "";
            if (action === "delete") {
                await send("remove_quarantined", { id, hash, confirmation: "DELETE" });
                message = "Removed permanently";
            } else {
                const reason = await send("verify_quarantined", { id, hash, original: path });
                if (reason !== null) throw Error("Hash matches. Restore unavailable. " + String(reason));
                message = "Hash matches. Original location available.";
                if (action === "restore") {
                    if (stopped()) break;
                    await send("restore_file", { id });
                    message = "Restored";
                }
            }
            results.push({ path, message, ok: true });
        } catch (e) {
            results.push({ path, message: e instanceof Error ? e.message : String(e), ok: false });
        }
        progress(results.length);
    }
    return results;
}
