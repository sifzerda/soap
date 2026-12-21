import Developer from "./Developer";

import { useState } from "react";
import { Droplets } from "lucide-react";
import Browsers from "./Browsers";
import Cleanup from "../src/pages/Cleanup";
import ExclusionSettings from "../src/components/settings/ExclusionSettings";


export default function Spritz({ embedded = false, onBusy }: { embedded?: boolean; onBusy?: (busy: boolean) => void }) {
    const [busy, changeBusy] = useState(false);
    function setBusy(next: boolean) { changeBusy(next); onBusy?.(next); }
    const [page, setPage] = useState(0);
    return <div className="flex h-full min-h-0 flex-col bg-background text-heading">
        <header className="flex flex-wrap items-center gap-3 border-b border-border bg-sidebar px-6 py-5">
            <Droplets className="text-accent" size={30} />
            <h1 className="text-2xl font-semibold">{!embedded && "Soap "}<span className="text-accent">Spritz</span></h1>
            <nav className="ml-auto flex flex-wrap gap-1" aria-label="Spritz">
                {["Cleanup", "Browsers", "Apps", "Developer", "Exclusions"].map((name, i) => <button disabled={busy} key={name}
                    aria-pressed={page === i} onClick={() => setPage(i)}
                    className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-hover aria-pressed:bg-accent/10 aria-pressed:text-accent">{name}</button>)}
            </nav>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto p-6">
            {page === 4 ? <ExclusionSettings cleanup /> : page === 3 ? <Developer busy={busy} onBusy={setBusy} /> : page === 1 || page === 2 ? <Browsers key={page} applications={page === 2} busy={busy} onBusy={setBusy} /> : <Cleanup onBusy={setBusy} />}
        </main>
    </div>;
}

