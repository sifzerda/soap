// src/components/dashboard/ScanCard.tsx

import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface ScanCardProps {
    icon: LucideIcon;
    title: string;
    description: string;
    selected?: boolean;
    onClick: () => void;
}

export default function ScanCard({ icon: Icon, title, description, selected, onClick }: ScanCardProps) {
    return (
        <button onClick={onClick} aria-pressed={selected}
            className={`group rounded-xl border p-5 text-left ${
                selected
                    ? "border-accent/60 bg-accent/5"
                    : "border-border bg-panel hover:border-accent/40 hover:bg-hover"
            }`}>

            <div className="mb-5 flex items-center justify-between">
                <div className="rounded-lg bg-accent/10 p-3 text-accent">
                    <Icon size={22} />
                </div>

                <ChevronRight size={18} className="text-muted group-hover:text-accent" />
            </div>

            <h3 className="mb-2 font-semibold">{title}</h3>

            <p className="text-sm leading-6 text-muted">{description}</p>
        </button>
    );
}