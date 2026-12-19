// src/pages/Quarantine.tsx

import { Archive } from "lucide-react";
import Panel from "../components/ui/Panel";

export default function Quarantine() {
    return (
        <Panel className="flex min-h-80 flex-col items-center justify-center">
            <Archive size={52} strokeWidth={1.3} className="mb-5 text-muted" />

            <h2 className="text-lg font-semibold">
                Quarantine unavailable
            </h2>

            <p className="mt-2 text-sm text-muted">
                Isolated threats will appear here once quarantine is configured.
            </p>
        </Panel>
    );
}