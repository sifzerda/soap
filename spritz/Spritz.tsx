import { sections, type Destination, type Section, type ToolProps } from "../src/utils/spritzNavigation";
import Preferences from "../src/components/settings/Preferences";
import Welcome from "../src/components/ui/Welcome";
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


type SpritzProps = ToolProps & (
    | { embedded: true; initial: Destination; onSettings: () => void }
    | { embedded?: false; initial?: never; onSettings?: never }
);

export default function Spritz({ embedded, initial = "Cleanup", busy, onBusy, onSettings }: SpritzProps) {
    const [profile, setProfile] = useState("");
    const [page, setPage] = useState<Section>(initial);
    const tool = { busy, onBusy };

    function navigate(name: Section) {
        if (busy) return;
        if (name === "Settings" && onSettings) return onSettings();
        setProfile("");
        setPage(name);
    }

    function content() {
        switch (page) {
            case "Cleanup": return <Cleanup {...tool} />;
            case "Browsers":
            case "App caches": return <Browsers {...tool} applications={page === "App caches"} />;
            case "Developer": return <Developer {...tool} />;
            case "Disk": return <Disk {...tool} />;
            case "Duplicates": return <Duplicates {...tool} />;
            case "Startup": return <Startup {...tool} />;
            case "Uninstaller": return <Installed {...tool} review={name => {
                setProfile(name);
                setPage("Leftovers");
            }} />;
            case "Leftovers": return <Leftovers {...tool} profile={profile} />;
            case "Privacy": return <Privacy />;
            case "Exclusions": return <ExclusionSettings cleanup />;
            case "Settings": return <div className="space-y-4">
                <Preferences edition="spritz" />
                <Preferences cleanup edition="spritz" />
                <ExclusionSettings cleanup />
            </div>;
        }
    }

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
            <span className="soap-activity" role="status" aria-atomic="true">{busy ? page+" in progress…" : ""}</span>
            <nav onKeyDown={navigateButtons} className="ml-auto flex flex-wrap gap-1" aria-label="Spritz">
                {sections.map(name => <button disabled={busy} key={name}
                    aria-current={page === name ? "page" : undefined} onClick={() => navigate(name)}
                    className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-hover aria-[current=page]:bg-accent/10 aria-[current=page]:text-accent">{name}</button>)}
            </nav>
        </header>
        <main key={page} id="soap-content" tabIndex={-1} aria-label={"Spritz · "+page} aria-busy={busy} className="min-h-0 flex-1 overflow-y-auto p-6">
            {!embedded && page === "Cleanup" && <div className="mb-4"><Welcome edition="spritz"/></div>}
            {content()}
        </main>
    </div>;
}

