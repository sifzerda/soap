// src/App.tsx

import { Shield, ScanSearch, Database, History, Settings } from "lucide-react";
import "./App.css";

const navigation = [
    { label: "Dashboard", icon: Shield },
    { label: "Scan", icon: ScanSearch },
    { label: "Quarantine", icon: Database },
    { label: "History", icon: History },
    { label: "Settings", icon: Settings },
];

export default function App() {
    return (
        <div className="flex h-screen bg-zinc-950 text-zinc-100">
            <aside className="w-60 shrink-0 border-r border-zinc-800 bg-zinc-900/50 p-5">
                <div className="mb-10 flex items-center gap-3">
                    <Shield size={30} className="text-emerald-400" />

                    <h1 className="text-xl font-semibold tracking-wide">
                        Soap
                    </h1>
                </div>

                <nav className="space-y-2">
                    {navigation.map(({ label, icon: Icon }, index) => (
                        <button
                            key={label}
                            disabled
                            className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm ${
                                index === 0
                                    ? "bg-emerald-400/10 text-emerald-400"
                                    : "text-zinc-400"
                            }`}
                        >
                            <Icon size={19} />
                            {label}
                        </button>
                    ))}
                </nav>
            </aside>

            <main className="flex flex-1 flex-col p-10">
                <h2 className="text-2xl font-semibold">Dashboard</h2>

                <div className="flex flex-1 flex-col items-center justify-center">
                    <div className="mb-7 rounded-full border border-emerald-400/20 bg-emerald-400/5 p-10">
                        <Shield size={90} strokeWidth={1.3} className="text-emerald-400" />
                    </div>

                    <h3 className="text-3xl font-semibold">
                        Soap Antivirus
                    </h3>

                    <p className="mt-3 text-sm text-zinc-400">
                        Scan engine has not been configured.
                    </p>

                    <button
                        disabled
                        className="mt-8 flex items-center gap-3 rounded-lg bg-zinc-800 px-8 py-3 text-zinc-500"
                    >
                        <ScanSearch size={20} />
                        Quick Scan
                    </button>
                </div>

                <footer className="flex justify-between border-t border-zinc-800 pt-5 text-xs text-zinc-500">
                    <span>Soap v0.1.0</span>
                    <span>Development Build</span>
                </footer>
            </main>
        </div>
    );
}