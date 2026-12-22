import Recovery from "../components/scanner/Recovery";
import { chromePlan } from "../utils/remediation";
import catalogue from "../rules/adware.json";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import NetworkReview from "../components/scanner/NetworkReview";
import LaunchReview from "../components/scanner/LaunchReview";
import Panel from "../components/ui/Panel";
import useExclusions from "../store/useExclusions";
import useScanStore from "../store/useScanStore";
import useAppStore from "../store/useAppStore";
import { classify } from "../utils/classify";
import { filterReview, type ReviewItem } from "../utils/adware";

interface Review {
    apps:number;
    manifests:number;
    firefox_profiles:number;
    firefox_extensions:number;
    skipped:number;
    limited:boolean;
    items:ReviewItem[];
}
const control = "rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-50";
const advice = {
    Application:"Check the publisher in Windows Installed Apps. Remove only software you recognise and no longer want.",
    Extension:"Check the ID, active version and permissions in the browser’s extension manager. Disable an unfamiliar extension first.",
    Policy:"Check browser management and ask your administrator before changing managed settings."
};

const definitions = new Map(catalogue.entries.map(entry=>[entry.id,entry]));
function Reference({id}: {id?:string|null}) {
    const entry = id && definitions.get(id);
    if (!entry) return null;
    return <details className="text-sm text-muted">
        <summary className="cursor-pointer text-accent">{entry.id} · {entry.category} · {entry.names[0]}</summary>
        <p className="mt-2">Listed names · {entry.names.join(", ")}</p>
        <p>Applies to {entry.scope === "Both" ? "desktop apps and extensions" : entry.scope.toLowerCase()+"s"}</p>
        <p className="select-text break-all">{entry.source.includes("microsoft.com") ? "Microsoft Security Intelligence" : "Malwarebytes"} · {entry.source}</p>
    </details>;
}

export default function Adware() {
    const [report,show] = useState<Review|null>(null);
    const [busy,wait] = useState(false);
    const [error,fail] = useState("");
    const [query,search] = useState("");
    const [kind,filter] = useState("");
    const [limit,expand] = useState(30);
    const exclusions = useExclusions(s=>s.rules);
    const open = useAppStore(s=>s.setActivePage);
    const scan = useScanStore(s=>s.status==="completed" || s.status==="cancelled" ? s.progress.detection : null);
    const flagged = scan?.detections.filter(item=>["Adware","Potentially unwanted"].includes(classify(item)));
    const [firefox, setFirefox] = useState("");
    const [listed, onlyListed] = useState(false);
    const [term, find] = useState("");
    const rows = filterReview(report?.items ?? [],kind,query,listed,firefox);
    const matches = catalogue.entries.filter(entry=>[entry.id,entry.category,...entry.names].some(text=>text.toLowerCase().includes(term.trim().toLowerCase())));
    async function run() {
        if (busy) return;
        wait(true);setFirefox("");onlyListed(false);fail("");show(null);expand(30);search("");filter("");
        try { show(await invoke<Review>("review_adware",{exclusions})); }
        catch(e) { fail(String(e)); }
        finally { wait(false); }
    }
    return <div className="mx-auto max-w-5xl space-y-4">
        <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Potentially unwanted software</h2>
                <button className={control+" text-accent"} onClick={run} disabled={busy}>{busy ? "Checking…" : "Run review"}</button>
            </div>
            <p className="my-3 text-sm text-muted">Review Windows desktop registrations, selected browser policies and Firefox add-ons and extension manifests for Chrome, Edge, Brave and Vivaldi. This check is read-only. A permission or matching name alone cannot establish that software is harmful.</p>
            <details className="text-sm text-muted"><summary className="cursor-pointer">What this checks</summary>
                <p className="mt-2">The offline catalogue matches listed names and numeric versions. A historical name match cannot identify a specific build. Extension checks cover search, home, startup and new tab overrides, proxy access and combinations of broad website access with sensitive permissions. Older or disabled versions may appear.</p>
                <p className="mt-2">Shield exclusions apply to manifest and Firefox metadata files. This review does not inspect browsing history, passwords or cookies. Results are cleared when you leave this page.</p>
            </details>
            <details className="mt-3 text-sm text-muted">
                <summary className="cursor-pointer">Firefox coverage</summary>
                <p className="mt-2">Checks standard and Microsoft Store profile folders. Saved metadata may include old profiles. Open about:addons in the relevant profile to confirm the current state. An enabled settings record does not establish which extension currently controls the setting.</p>
                <p className="mt-2">Optional permissions and some site grants may be absent from Firefox’s saved records. Shield skips built-in add-ons and does not open extension packages.</p>
            </details>
            <details className="mt-3 text-sm">
                <summary className="cursor-pointer">Offline catalogue v{catalogue.version} · {catalogue.entries.length} entries · {catalogue.entries.reduce((n,e)=>n+e.names.length,0)} names</summary>
                <input className={control+" my-3 w-full"} type="search" aria-label="Search catalogue" placeholder="Search listed names, IDs or categories" value={term} onChange={e=>find(e.target.value)}/>
                <div className="max-h-64 space-y-3 overflow-y-auto">{matches.map(entry=><Reference key={entry.id} id={entry.id}/>)}
                    {!matches.length && <p>No catalogue entries match.</p>}
                </div>
            </details>
            {error && <p role="alert" className="mt-3">{error}</p>}
        </Panel>
        <Panel>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">{flagged ? "Latest session file scan · "+flagged.length+" adware or potentially unwanted findings" : "Run a file scan for separate signature-based results."}</p>
                <button className={control} onClick={()=>open(flagged ? "detections" : "scan")}>{flagged ? "View detections" : "Go to Scan"}</button>
            </div>
        </Panel>
        <Recovery />
        <LaunchReview />
        <NetworkReview />
        {report && <Panel>
            <p role="status">{report.items.length} to review · {report.apps} app registrations · {report.manifests} Chromium manifests · {report.firefox_extensions} Firefox extensions across {report.firefox_profiles} profiles</p>
            {(report.limited || report.skipped>0) && <p className="my-2 text-sm text-amber-400">Partial coverage · {report.skipped} skipped or excluded entries. {report.limited && "A review limit was reached."}</p>}
            <div className="my-4 flex flex-wrap gap-3">
                <input className={control} aria-label="Search review" placeholder="Search findings" type="search" value={query} onChange={e=>{search(e.target.value);expand(30);}}/>
                <select className={control} aria-label="Finding type" value={kind} onChange={e=>{filter(e.target.value);setFirefox("");expand(30);}}>
                    <option value="">All findings</option><option>Application</option><option>Extension</option><option>Policy</option>
                </select>
                <select className={control} aria-label="Firefox status" value={firefox} onChange={e=>{setFirefox(e.target.value);filter("");expand(30);}}>
                    <option value="">All browsers and apps</option>
                    <option value="all">Firefox · All findings</option>
                    {["Active","Disabled","Inactive","Unknown"].map(state=><option key={state} value={state}>Firefox · {state}</option>)}
                </select>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={listed} onChange={e=>{onlyListed(e.target.checked);expand(30);}}/>Catalogue matches only</label>
            </div>
            {!rows.length && <p>{report.items.length ? "No matching findings." : "No indicators found in the entries checked."}</p>}
            {rows.slice(0,limit).map((row,i)=><article key={i} className="space-y-2 border-t border-border py-4">
                <p className="text-xs text-accent">{row.kind} · Review{row.firefox && " · Firefox · "+row.firefox}</p>
                <strong className="break-all">{row.name}</strong>
                <Reference id={row.indicator}/>
                {chromePlan(row) && <details className="text-sm">
                    <summary className="cursor-pointer text-accent">Prepare Chrome disable plan</summary>
                    <p className="my-2">Verify this profile, ID and version. Select the plan and press Ctrl+C. See Chrome extension recovery above. Copying does not change the browser.</p>
                    <textarea className={control+" w-full"} aria-label="Chrome recovery plan" readOnly value={chromePlan(row)} onFocus={e=>e.target.select()}/>
                </details>}
                <p className="select-text break-all text-sm text-muted">{row.location}</p>
                <ul className="list-disc pl-5 text-sm">{row.evidence.map(reason=><li key={reason}>{reason}</li>)}</ul>
                <p className="text-sm text-muted">{advice[row.kind]}</p>
            </article>)}
            {rows.length>limit && <button className={control} onClick={()=>expand(limit+30)}>Show more</button>}
        </Panel>}
    </div>;
}
