import { useState } from "react";
import { pending } from "./utils/interruption";

export default function RecoveryNotice() {
    const [keys, setKeys] = useState(() => {
        try { return pending(localStorage); } catch { return []; }
    });
    if (!keys.length) return null;
    return <aside role="alert" style={{position:"fixed",bottom:18,right:18,zIndex:9999,maxWidth:"min(420px, 90vw)",padding:18,background:"#142638",color:"#fff",borderRadius:12}}>
        <strong>Soap couldn’t confirm completion</strong>
        <p>Check for another open window before starting again.</p>
        {keys.some(k => k.includes(".scan.")) && <p>Check scan history. If the report is missing, start a fresh scan.</p>}
        {keys.some(k => k.includes(".cleanup.")) && <p>Some items may have moved. Check the Recycle Bin and preview cleanup again.</p>}
        <button style={{textDecoration:"underline"}} onClick={() => {
            try { keys.forEach(key => localStorage.removeItem(key)); } catch { /* Dismiss for this session. */ }
            setKeys([]);
        }}>Dismiss</button>
    </aside>;
}
