export function privatePath(path) {
    const name = path.split(/[\\/]/).pop().toLowerCase();
    return /^soap-[a-f0-9-]{36}\.partial$/.test(name) || (name !== ".env.example" && /^\.env(?:\.|$)/.test(name)) ||
        /\.(key|pem|p12|pfx|db(?:-.*)?|sqlite3?(?:-.*)?|key\.bak|pem\.bak|pfx\.bak)$/.test(name);
}

export function npmMetadata(lock) {
    if (!lock.packages?.[""]) throw Error("Missing npm root package.");
    let registry = 0, bundled = 0;
    for (const [path,item] of Object.entries(lock.packages)) {
        if (!path) continue;
        if (item.inBundle && !item.resolved && !item.integrity) {
            const parent = path.slice(0,path.lastIndexOf("/node_modules/"));
            if (parent && lock.packages[parent]?.integrity) { bundled++; continue; }
        }
        if (!item.resolved?.startsWith("https://registry.npmjs.org/") ||
            !/^sha512-[A-Za-z0-9+/]{86}==$/.test(item.integrity ?? ""))
            throw Error("Review npm lock entry with unexpected source or integrity metadata: "+path);
        registry++;
    }
    if (!registry) throw Error("Empty npm dependency inventory.");
    return {registry,bundled};
}

export function cargoMetadata(raw) {
    let count = 0;
    for (const block of raw.split(/^\[\[package\]\]\s*$/m).slice(1)) {
        if (!/^source\s*=/m.test(block)) continue;
        if (!/^source = "registry\+https:\/\/github\.com\/rust-lang\/crates.io-index"\r?$/m.test(block) ||
            !/^checksum = "[a-f0-9]{64}"\r?$/m.test(block))
            throw Error("Review Cargo lock entry with unexpected source or checksum metadata.");
        count++;
    }
    if (!count) throw Error("Empty Cargo dependency inventory.");
    return count;
}
