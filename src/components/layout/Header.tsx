// src/components/layout/Header.tsx

import { ShieldAlert } from "lucide-react";
import { NAVIGATION } from "../../constants/navigation";
import useAppStore from "../../store/useAppStore";

export default function Header() {
    const activePage = useAppStore((state) => state.activePage);
    const page = NAVIGATION.find((item) => item.id === activePage);

    return (
        <header className="flex min-h-24 shrink-0 items-center justify-between border-b border-border px-8">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight">
                    {page?.label}
                </h1>

                <p className="mt-1 text-sm text-muted">
                    {page?.description}
                </p>
            </div>

            <div className="flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/5 px-4 py-2 text-xs text-amber-400">
                <ShieldAlert size={16} />
                Detection disabled
            </div>
        </header>
    );
}