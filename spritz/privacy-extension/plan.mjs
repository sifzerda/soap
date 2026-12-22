export const labels = {
    history: "Browsing history",
    downloads: "Completed download records",
    cookies: "Cookies",
    storage: "Site storage"
};

function origin(input) {
    if (typeof input !== "string" || input.length > 512 ||
        !/^https?:\/\/[^\s\\/?#@%*]+\/?$/i.test(input)) {
        throw Error("Enter one complete HTTP or HTTPS origin per line, without paths or wildcards.");
    }
    const url = new URL(input);
    if (!url.hostname || url.hostname.endsWith(".") || url.hostname.startsWith(".") || url.hostname.includes(".."))
        throw Error("Check the protected host name.");
    return url.origin;
}

export function validate(plan) {
    if (!plan || plan.version !== 1 || !Object.hasOwn(labels, plan.kind) || typeof plan.kind !== "string" ||
        Object.keys(plan).sort().join(",") !== "days,kind,protect,version" ||
        !Array.isArray(plan.protect) || plan.protect.length > 50) throw Error("Invalid Spritz plan. Use up to 50 protected origins.");
    const protect = [...new Set(plan.protect.map(origin))];
    const timed = plan.kind === "history" || plan.kind === "downloads";
    if (timed && protect.length) throw Error("History cleanup is blocked while protected sites are listed. Use the browser to remove individual entries.");
    if (timed ? ![7,14,30,90,180,365].includes(plan.days) : plan.days !== null)
        throw Error("Invalid retention setting.");
    return { version:1, kind:plan.kind, days:plan.days, protect };
}

export function preview(plan, now = Date.now()) {
    const p = validate(plan);
    const cutoff = p.days ? now - p.days * 86400000 : null;
    const notes = [labels[p.kind]];
    if (cutoff !== null) {
        notes.push("Keep the last " + p.days + " days. Remove records before " + new Date(cutoff).toISOString() + ".");
        notes.push(p.kind === "downloads" ? "Downloaded files stay on disk." : "Synced history may also change on other devices.");
    } else {
        notes.push("All time · " + (p.protect.length ? "All ordinary websites except the exclusions below." : "All ordinary websites. No exclusions."));
        notes.push(p.kind === "cookies" ? "You may be signed out. Cookie exemptions cover the whole registrable domain." :
            "This can remove offline work, preferences and sign-ins. Only exact origins are protected. List each scheme, subdomain and port separately.");
        notes.push(...p.protect);
    }
    return {plan:p, cutoff, text:notes.join("\n")};
}
