import Privacy from "./Privacy";
import Leftovers from "./Leftovers";
import Installed from "./Installed";
import Startup from "./Startup";
import Duplicates from "./Duplicates";
import Disk from "./Disk";
import Developer from "./Developer";

import SkipContent from "../src/components/ui/SkipContent";
import { navigateButtons } from "../src/utils/navigationKeys";
import { useState } from "react";
import { Droplets } from "lucide-react";
import Browsers from "./Browsers";
import Cleanup from "../src/pages/Cleanup";
import ExclusionSettings from "../src/components/settings/ExclusionSettings";


const sections = ["Cleanup", "Browsers", "App caches", "Developer", "Disk", "Duplicates", "Startup", "Uninstaller", "Leftovers", "Privacy", "Exclusions"];

export default function Spritz({ embedded = false, onBusy }: { embedded?: boolean; onBusy?: (busy: boolean) => void }) {
    const [busy, changeBusy] = useState(false);
    function setBusy(next: boolean) { changeBusy(next); onBusy?.(next); }
    const [profile, setProfile] = useState("");
    const [page, setPage] = useState(0);
    return <div className="flex h-full min-h-0 flex-col bg-background text-heading">
        {!embedded && <SkipContent />}
        <header className="spritz-header flex flex-wrap items-center gap-3 border-b border-border bg-sidebar px-6 py-5">
            <Droplets aria-hidden="true" className="text-accent" size={30} />
            <h1 className="text-2xl font-semibold">{!embedded && "Soap "}<span className="text-accent">Spritz</span></h1>
            {!embedded && <details className="text-sm">
                <summary className="cursor-pointer">Manual updates</summary>
                <p>Check GitHub Releases for an installer explicitly labelled Soap Spritz. If none is available, keep your current installation.</p>
                <code className="select-text break-all">https://github.com/sifzerda/soap/releases</code>
            </details>}
            <span className="soap-activity" role="status" aria-atomic="true">{busy ? sections[page]+" in progress…" : ""}</span>
            <nav onKeyDown={navigateButtons} className="ml-auto flex flex-wrap gap-1" aria-label="Spritz">
                {sections.map((name, i) => <button disabled={busy} key={name}
                    aria-current={page === i ? "page" : undefined} onClick={() => { setProfile(""); setPage(i); }}
                    className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-hover aria-[current=page]:bg-accent/10 aria-[current=page]:text-accent">{name}</button>)}
            </nav>
        </header>
        <main key={page} id="soap-content" tabIndex={-1} aria-label={"Spritz · "+sections[page]} aria-busy={busy} className="min-h-0 flex-1 overflow-y-auto p-6">
            {page === 1 || page === 2 ? <Browsers key={page} applications={page === 2} busy={busy} onBusy={setBusy} />
                : page === 3 ? <Developer busy={busy} onBusy={setBusy} />
                : page === 4 ? <Disk busy={busy} onBusy={setBusy} />
                : page === 5 ? <Duplicates busy={busy} onBusy={setBusy} />
                : page === 6 ? <Startup busy={busy} onBusy={setBusy} />
                : page === 7 ? <Installed review={name=>{setProfile(name); setPage(8);}} busy={busy} onBusy={setBusy} />
                : page === 8 ? <Leftovers profile={profile} busy={busy} onBusy={setBusy} />
                : page === 9 ? <Privacy />
                : page === 10 ? <ExclusionSettings cleanup />
                : <Cleanup onBusy={setBusy} />}
        </main>
    </div>;
}

