// src/components/settings/UpdateSettings.tsx

import { pollWhile } from "../../utils/pollWhile";
import { useState } from "react";
import { due, frequency, timestamp } from "../../utils/updateSchedule";
import { Channel, invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import Panel from "../ui/Panel";
import useScanStore from "../../store/useScanStore";
import { isScanActive } from "../../utils/scanState";
import { version as current } from "../../../package.json";

const combined = import.meta.env.VITE_SOAP_SUITE === "1";
const edition = combined ? "Soap (Shield + Spritz)" : "Soap Shield";
const key = combined ? "soap-update-combined" : "soap-update-shield";
type Release = [string,string,string];

function preferences() {
    try {
        const saved = JSON.parse(localStorage.getItem(key+"-preferences") || "{}");
        const now = Date.now();
        return {mode:frequency(saved.mode),success:timestamp(saved.success,now),attempt:timestamp(saved.attempt,now)};
    } catch { return {mode:frequency(null),success:0,attempt:0}; }
}

function previous() {
    try {
        const target = localStorage.getItem(key);
        if (!target || !/^\d+\.\d+\.\d+$/.test(target)) return "";
        localStorage.removeItem(key);
        if (target === current) return "Update installed. Running " + current + ".";
        return "Last installation targeted " + target + ". Check for updates again if it was interrupted.";
    } catch { return ""; }
}

export const useUpdate = create(() => ({
    ...preferences(), unsaved:false, installing:false, busy: false, release: null as Release | null, message: previous(),
    percent: null as number | null, failed: false
}));

function remember(change: Partial<ReturnType<typeof preferences>>) {
    useUpdate.setState(change);
    const {mode,success,attempt} = useUpdate.getState();
    try {
        localStorage.setItem(key+"-preferences",JSON.stringify({mode,success,attempt}));
        useUpdate.setState({unsaved:false});
    } catch { useUpdate.setState({unsaved:true}); }
}

export function scheduleUpdates() {
    function tick() {
        const {busy,mode,success,attempt,release} = useUpdate.getState();
        if (!busy && !release && !isScanActive(useScanStore.getState().status) && due(mode,success,attempt,Date.now())) void request(null);
    }
    return pollWhile(useUpdate.subscribe, () => {
        const { mode, release } = useUpdate.getState();
        return frequency(mode) !== "manual" && !release;
    }, tick, { initial: 5000, interval: 60000 });
}

async function request(target: Release | null) {
    if (useUpdate.getState().busy) return;
    const set = useUpdate.setState;
    remember({attempt:Date.now()});
    set({installing:Boolean(target),busy:true, release:null, failed:false, message:"Checking GitHub Releases…", percent:null});
    let active = true;
    let launched = false;
    try {
        const progress = new Channel<[number, number | null]>();
        progress.onmessage = ([bytes,total]) => {
            if (active) set({ percent: total ? Math.min(100,bytes*100/total) : null,
                message:"Downloaded " + (bytes/1048576).toFixed(1) + " MiB" });
        };
        if (target) {
            try { localStorage.setItem(key,target[0]); } catch { /* Optional restart notice. */ }
        }
        const release = await invoke<Release|null>("soap_update", {
            expected:target ? [target[0],target[1]] : null, progress
        });
        launched = Boolean(target && release);
        remember({success:Date.now()});
        if (!release) set({message:"No newer release available."});
        else if (target) set({message:"Installer started."});
        else set({release,message:edition+" "+release[0]+" is available. Installation closes Soap."});
    } catch (error) {
        set({failed:true,message:"Update failed. "+String(error)});
    } finally {
        if (target && !launched) {
            try { localStorage.removeItem(key); } catch { /* Optional restart notice. */ }
        }
        active = false;
        set({installing:false,busy:false,percent:null});
    }
}

export default function UpdateSettings() {
    const {busy,release,message,percent,failed,mode,success,unsaved} = useUpdate();
    const [confirming, confirm] = useState<Release|null>(null);
    const scanning = useScanStore(s=>isScanActive(s.status));
    const style = "rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-50";
    return <Panel className="space-y-3 text-sm">
        <h2 className="text-lg font-semibold">{edition} updates</h2>
        <p className="text-muted">Installed version {current} · GitHub Releases</p>
        <label className="flex flex-wrap items-center gap-3">Check for updates
            <select className="rounded-lg border border-border bg-panel p-2" value={mode}
                onChange={e=>remember({mode:frequency(e.target.value)})}>
                <option value="manual">Manually</option>
                <option value="daily">Daily while Soap is open</option>
                <option value="weekly">Weekly while Soap is open</option>
            </select>
        </label>
        <p>Last successful check · {success ? new Date(success).toLocaleString() : "Never"}</p>
        <p className="text-muted">Automatic checks contact GitHub. Downloads and installation require your confirmation.</p>
        {unsaved && <p role="alert">Could not save preferences. Changes apply to this session only.</p>}
        <p role="status" className="break-words">{message}</p>
        {release?.[2] && <div className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-background p-3">{release[2]}</div>}
        {failed && <p>Retry to fetch the latest release. If the problem persists, keep your existing installation and check the publisher’s release instructions.</p>}
        <div className="flex flex-wrap gap-3">
            <button className={style} disabled={busy} onClick={()=>void request(null)}>{failed?"Retry check":"Check for updates"}</button>
            {release && (confirming === release ? <>
                <p className="w-full">Save your work. Installing {edition} {release[0]} closes Soap.</p>
                <button className={style} disabled={busy || scanning} onClick={()=>{confirm(null); void request(release);}}>Confirm installation</button>
                <button className={style} onClick={()=>confirm(null)}>Cancel</button>
            </> : <button className={style} disabled={busy || scanning} onClick={()=>confirm(release)}>
                Download and install {release[0]}
            </button>)}
        </div>
        {percent !== null && <progress aria-label="Download progress" max={100} value={percent}/>}
    </Panel>;
}
