import {useState} from "react";
import {ArrowRight, BookOpen} from "lucide-react";
import {guide, type Edition} from "../../utils/welcome";

export default function Welcome({edition}: {edition:Edition}) {
    const key = "soap-guide-v1-"+edition;
    const [step,setStep] = useState(() => {
        try { return localStorage.getItem(key)==="done" ? -1 : 0; }
        catch { return 0; }
    });
    function dismiss() {
        try { localStorage.setItem(key,"done"); } catch { /* Session only */ }
        setStep(-1);
    }
    if (step<0) return <button className="inline-flex items-center gap-2 text-sm text-muted hover:text-accent"
        onClick={()=>setStep(0)}><BookOpen size={15}/>Getting started</button>;
    const steps=guide(edition);
    const [title,body]=steps[step];
    return <section aria-label="Getting started" className="rounded-xl border border-accent/30 bg-accent/5 p-4">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-accent">
            <span>GETTING STARTED · {step+1} / {steps.length}</span>
            <button className="text-sm font-normal text-muted hover:text-heading" onClick={dismiss}>Skip guide</button>
        </div>
        <div aria-live="polite" aria-atomic="true">
            <h2 className="mt-2 text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
        </div>
        <div className="mt-3 flex items-center gap-4 text-sm">
            {step>0 && <button onClick={()=>setStep(step-1)}>Back</button>}
            <button className="inline-flex items-center gap-2 font-semibold text-accent"
                onClick={()=>step===steps.length-1 ? dismiss() : setStep(step+1)}>
                {step===steps.length-1 ? "Finish guide" : "Next"}<ArrowRight size={15}/>
            </button>
        </div>
    </section>;
}
