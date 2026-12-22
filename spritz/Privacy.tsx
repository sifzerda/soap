import { useState } from "react";
import Panel from "../src/components/ui/Panel";
import { labels, preview } from "./privacy-extension/plan.mjs";

const control = "rounded-lg border border-border bg-background px-3 py-2 text-sm";
const key = "spritz.protectedOrigins.v1";
function load() {
    try { return localStorage.getItem(key) ?? ""; } catch { return null; }
}

export default function Privacy() {
    const [kind, choose] = useState("history");
    const [days, retain] = useState(30);
    const [sites, setSites] = useState(load);
    const [copied, status] = useState("");
    const timed = kind === "history" || kind === "downloads";
    if (sites === null) return <Panel>Protected sites could not be loaded. Restore local storage before preparing a plan.</Panel>;
    let code = "", summary = "", error = "";
    try {
        const result = preview({ version:1, kind, days:timed ? days : null,
            protect:sites.split(/\r?\n/).map(s=>s.trim()).filter(Boolean) });
        code = JSON.stringify(result.plan);
        summary = result.text;
    } catch(e) { error = String(e); }
    async function copy() {
        try { await navigator.clipboard.writeText(code); status("Copied. Review the plan in the intended Chrome profile."); }
        catch { status("Select the plan below and press Ctrl+C."); }
    }
    return <div className="mx-auto max-w-4xl space-y-4">
        <Panel>
            <h2 className="text-xl font-semibold">Browser privacy</h2>
            <p className="my-3 text-sm text-muted">Prepare one action for Chrome. Nothing is removed until you review and confirm inside the browser. The plan includes any protected sites you enter.</p>
            <div className="flex flex-wrap gap-3">
                <select aria-label="Privacy action" className={control} value={kind} onChange={e=>{choose(e.target.value);status("");}}>
                    {Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}
                </select>
                {timed && <select className={control} aria-label="Retention" value={days} onChange={e=>{retain(Number(e.target.value));status("");}}>
                    {[7,14,30,90,180,365].map(n=><option key={n} value={n}>Keep last {n} days</option>)}
                </select>}
            </div>
            <label className="mt-4 block text-sm">Protected origins · saved locally
                <textarea className={control+" mt-2 block w-full"} rows={3} spellCheck={false} placeholder="https://accounts.example.com" value={sites}
                    onChange={e=>{const v=e.target.value;status("");try {localStorage.setItem(key,v);setSites(v);} catch {setSites(null);}}}/>
            </label>
            <p className="text-sm text-muted">One full origin per line. Chrome supports exclusions for cookies and storage only. Site protection is separate from file exclusions.</p>
        </Panel>
        <Panel>
            <h3 className="font-semibold">Review scope</h3>
            {error ? <p role="alert" className="mt-3 text-amber-400">{error}</p> : <>
                <p className="my-3 whitespace-pre-wrap break-all text-sm">{summary}</p>
                <p className="mb-3 text-sm text-muted">The browser calculates the final cutoff when you review. Changes to this list do not update previously copied plans.</p>
                <textarea className={control+" w-full"} readOnly aria-label="Cleanup plan" value={code} onFocus={e=>e.target.select()}/>
                <button className={control+" mt-2 text-accent"} onClick={copy}>Copy plan</button>
                <p role="status" className="mt-2 text-sm">{copied}</p>
            </>}
        </Panel>
        <Panel>
            <h3 className="font-semibold">Run in Chrome</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
                <li>In the intended profile, open chrome://extensions, enable Developer mode and choose Load unpacked. Select the spritz/privacy-extension folder from the Soap source project.</li>
                <li>Open Soap Privacy from Extensions. Paste the plan, review its scope and verify the profile. Check sync before confirming.</li>
                <li>For other browsers, use their own privacy controls. Spritz plans apply only through the companion.</li>
            </ol>
        </Panel>
    </div>;
}
