const prefix = "soap.pending.";
type Operation = "scan" | "cleanup";

export function pending(storage: Storage) {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix) && /^(scan|cleanup)\.[a-f0-9-]{36}$/.test(key.slice(prefix.length))) keys.push(key);
    }
    return keys;
}

export async function tracked<T>(kind: Operation, run: () => Promise<T>): Promise<T> {
    let key = "";
    try {
        key = prefix + kind + "." + crypto.randomUUID();
        localStorage.setItem(key, "1");
    } catch { /* Storage is optional. */ }
    try { return await run(); }
    finally {
        try { if (key) localStorage.removeItem(key); } catch { /* May leave a reminder. */ }
    }
}
