import {useEffect,useRef} from "react";
export default function Confirm({cancel,accept}:{cancel:()=>void;accept:()=>void}) {
    const ref=useRef<HTMLDialogElement>(null);
    useEffect(()=>{
        const dialog=ref.current!;
        const previous=document.activeElement;
        dialog.showModal();
        return ()=>{
            dialog.close();
            if(previous instanceof HTMLElement) previous.focus();
        };
    },[]);
    return <dialog ref={ref} aria-labelledby="replace-title" aria-describedby="replace-description"
        onCancel={e=>{e.preventDefault();cancel();}}
        className="m-auto max-w-md rounded-xl border border-border bg-panel p-6 text-heading backdrop:bg-black/60">
        <h2 id="replace-title" className="text-lg font-semibold">Clear current scan details?</h2>
        <p id="replace-description" className="my-4 text-sm text-muted">Preparing another scan clears these details. Unsaved results may be lost.</p>
        <div className="flex justify-end gap-4 text-sm">
            <button onClick={cancel}>Keep details</button>
            <button className="rounded-lg bg-accent px-3 py-2 font-semibold text-zinc-950" onClick={accept}>Clear and continue</button>
        </div>
    </dialog>;
}
