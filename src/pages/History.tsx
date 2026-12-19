// src/pages/History.tsx

import { History as HistoryIcon } from "lucide-react";
import Panel from "../components/ui/Panel";

export default function History() {
    return (
        <Panel className="flex min-h-80 flex-col items-center justify-center">
            <HistoryIcon size={52} strokeWidth={1.3} className="mb-5 text-muted" />

            <h2 className="text-lg font-semibold">
                No scan history
            </h2>

            <p className="mt-2 text-sm text-muted">
                Completed scans and detection reports will appear here.
            </p>
        </Panel>
    );
}