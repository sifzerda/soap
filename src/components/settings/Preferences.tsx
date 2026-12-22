import {useState} from "react";
import {SlidersHorizontal,Brush} from "lucide-react";
import Panel from "../ui/Panel";
import usePreferences from "../../store/usePreferences";
import {ages,scales,sizes,resetSection} from "../../utils/preferences";

type Choice = [key:"scale"|"rows"|"system"|"cache"|"developer",label:string,values:number[],suffix:string];
const display:Choice[]=[["scale","Interface size",scales,"%"],["rows","Results per group",sizes," rows"]];
const cleanupChoices:Choice[]=[["system","System files",ages," days"],["cache","Browser and app caches",ages," days"],["developer","Developer logs",ages," days"]];

export default function Preferences({cleanup=false,edition}:{cleanup?:boolean;edition:"combined"|"shield"|"spritz"}) {
    const {values,change,unsaved}=usePreferences();
    const [confirm,ask]=useState(false);
    const Icon=cleanup ? Brush : SlidersHorizontal;
    const scope=edition==="combined" ? "Quarantine, removal history and cleanup previews" :
        edition==="shield" ? "Quarantine and removal history" : "Cleanup previews";
    return <Panel className="space-y-4 text-sm">
        <h2 className="flex items-center gap-3 text-lg font-semibold">
            <Icon aria-hidden className="text-accent" size={21}/>{cleanup ? "Cleanup defaults" : "Display and accessibility"}
        </h2>
        <p className="text-muted">{cleanup
            ? "Choose the minimum file age for new previews. You can adjust it before previewing. No files are selected or removed automatically."
            : scope+" use the group size below. Display changes apply immediately."}</p>
        {(cleanup ? cleanupChoices : display).map(([key,label,options,suffix])=>
            <label key={key} className="flex flex-wrap items-center justify-between gap-3">
                {label}
                <select className="rounded-lg border border-border bg-background px-3 py-2" value={values[key]}
                    onChange={e=>{ask(false);change({[key]:Number(e.target.value)});}}>
                    {options.map(n=><option key={n} value={n}>{n}{suffix}</option>)}
                </select>
            </label>)}
        {!cleanup && <label className="flex items-center gap-3">
            <input type="checkbox" checked={values.reduced} onChange={e=>{ask(false);change({reduced:e.target.checked});}}/>
            Reduce motion even when Windows animations are enabled
        </label>}
        {unsaved && <p role="alert" className="text-amber-400">Storage unavailable. Changes apply to this session only.</p>}
        <div className="flex flex-wrap gap-3 border-t border-border pt-3">
            {confirm ? <>
                <p className="w-full">Reset only these preferences? Exclusions, schedules and history will stay unchanged.</p>
                <button className="text-accent" onClick={()=>{change(resetSection(values,cleanup));ask(false);}}>Confirm reset</button>
                <button onClick={()=>ask(false)}>Cancel</button>
            </> : <button className="text-accent" onClick={()=>ask(true)}>Reset {cleanup?"cleanup":"display"} preferences</button>}
        </div>
    </Panel>;
}
