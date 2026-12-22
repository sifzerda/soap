// src/components/ui/Panel.tsx

import type { ReactNode } from "react";

interface PanelProps {
    children: ReactNode;
    className?: string;
}

export default function Panel({ children, className = "" }: PanelProps) {
    return (
        <section className={`soap-panel min-w-0 rounded-xl border border-border bg-panel p-6 ${className}`}>
            {children}
        </section>
    );
}