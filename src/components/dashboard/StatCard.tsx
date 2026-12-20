// src/components/dashboard/StatCard.tsx

import type { LucideIcon } from "lucide-react";
import Panel from "../ui/Panel";

interface StatCardProps {
    icon: LucideIcon;
    label: string;
    value: string;
    color?: string;
}

export default function StatCard({ icon: Icon, label, value, color = "text-accent" }: StatCardProps) {
    return (
        <Panel>
            <div className="flex items-center justify-between">
                <span className="text-sm text-muted">{label}</span>

                <Icon size={20} className={color} />
            </div>

            <p className="mt-4 text-2xl font-semibold">
                {value}
            </p>
        </Panel>
    );
}