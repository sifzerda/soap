import ModuleBadge from "../ui/ModuleBadge";
// src/components/layout/Header.tsx

import { Shield } from "lucide-react";
import { NAVIGATION } from "../../constants/navigation";
import useAppStore from "../../store/useAppStore";

export default function Header() {
    const activePage = useAppStore((state) => state.activePage);
    const page = NAVIGATION.find((item) => item.id === activePage);

    return (
        <header className="shield-header flex min-h-20 gap-4 shrink-0 items-center justify-between border-b border-border px-8">
            <div className="flex min-w-0 items-center gap-3">
                <ModuleBadge size={36} />
                <div className="min-w-0">
                    <h1 id="shield-title" aria-live="polite" aria-atomic="true" className="text-2xl font-semibold tracking-tight">{page?.label}</h1>
                    <p className="mt-1 text-sm text-muted">{page?.description}</p>
                </div>
            </div>

            <div className="flex items-center gap-2 rounded-full border shrink-0 border-border bg-panel px-3 py-2 text-xs text-muted">
                <Shield size={16} />
                No live monitoring
            </div>
        </header>
    );
}