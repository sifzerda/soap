export interface Program {
    name: string;
    version: string;
    publisher: string;
    scope: string;
    date: string;
    bytes: number | null;
    product: string | null;
}

export function dateLabel(value: string) {
    if (!/^\d{8}$/.test(value)) return "";
    const iso = [value.slice(0,4),value.slice(4,6),value.slice(6)].join("-");
    const d = new Date(iso+"T00:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === iso ? iso : "";
}

export function programs(items: Program[], query: string, scope: string, sort: string) {
    const term = query.trim().toLowerCase();
    return items.filter(p => (!scope || p.scope === scope) &&
        [p.name,p.publisher,p.version].some(s=>s.toLowerCase().includes(term)))
        .sort((a,b) => (sort === "size" ? (b.bytes ?? -1)-(a.bytes ?? -1) :
            sort === "date" ? dateLabel(b.date).localeCompare(dateLabel(a.date)) : 0)
            || a.name.localeCompare(b.name));
}

const profiles = ["Discord","Slack","Visual Studio Code","GitHub Desktop","Obsidian","Postman","Notion","Figma"];

export function profileName(name:string) {
    const plain = name.trim().replace(/\s+\((?:user|system|x64|x86)\)$/i,"").toLowerCase();
    if (plain === "microsoft visual studio code") return "Visual Studio Code";
    return profiles.find(p=>p.toLowerCase()===plain) ?? "";
}

export function followUp(target:Program, items:Program[], partial:boolean) {
    const profile = profileName(target.name);
    if (partial || !items.length) return "unknown";
    const present = items.some(item =>
        (target.product && item.product && item.product.toLowerCase()===target.product.toLowerCase()) ||
        item.name.trim().toLowerCase()===target.name.trim().toLowerCase() ||
        (profile && profileName(item.name)===profile));
    return present ? "present" : "absent";
}

export function routeRows(items:Program[], route:string) {
    if (route==="msi") return items.filter(p=>p.product);
    if (route==="settings") return items.filter(p=>!p.product);
    return items;
}
