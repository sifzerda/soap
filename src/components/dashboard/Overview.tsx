import { shortcuts, type Destination } from "../../utils/spritzNavigation";
import {createContext,useContext} from "react";
import {ShieldCheck,Droplets} from "lucide-react";
import useSettingsStore from "../../store/useSettingsStore";
import useClamAVStore from "../../store/useClamAVStore";
import useAppStore from "../../store/useAppStore";
import {engineLabel} from "../../utils/welcome";


export const OpenSpritz=createContext<((destination:Destination)=>void)|null>(null);

const card="flex flex-col gap-2 rounded-xl border border-border bg-panel p-4 text-sm";
const link="text-accent hover:underline disabled:opacity-50";

function RefreshStatus() {
    const loading = useClamAVStore(s => s.loading);
    return <button className={link} disabled={loading} onClick={() => void useClamAVStore.getState().refreshStatus()}>Refresh status</button>;
}

function ShieldCard() {
    const enabled=useSettingsStore(s=>s.enableClamAV);
    const status = useClamAVStore(s => s.status);
    const error = useClamAVStore(s => s.error);
    const label=engineLabel(enabled,status,error);
    const settings=useAppStore(s=>s.openSettings);
    return (
        <section className={card}>
            <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck aria-hidden size={18} className="text-accent"/>Shield</h2>
            <p role="status">ClamAV · {label}</p>
            {enabled && status?.running && !error && status.databaseVersion && <p className="text-xs text-muted">Database {status.databaseVersion}</p>}
            <div className="mt-auto flex gap-4">
                <button className={link} onClick={()=>settings("Detection")}>Detection settings</button>
                <RefreshStatus />
            </div>
        </section>
    );
}

export default function Overview() {
    const open=useContext(OpenSpritz);
    return <div className={open?"grid gap-3 md:grid-cols-2":""}>
        <ShieldCard />
        {open && <section className={card}>
            <h2 className="flex items-center gap-2 font-semibold"><Droplets aria-hidden size={18} className="text-accent"/>Spritz</h2>
            <p>Review temporary files, storage and startup apps.</p>
            <div className="mt-auto flex flex-wrap gap-4">
                {shortcuts.map(name=><button key={name} className={link} onClick={()=>open(name)}>{name}</button>)}
            </div>
        </section>}
    </div>;
}
