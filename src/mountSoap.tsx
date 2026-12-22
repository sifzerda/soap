import ModulePalette from "./components/ui/ModulePalette";
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { installPreferences } from "./store/usePreferences";
import RecoveryNotice from "./RecoveryNotice";

export function mountSoap(app: ReactElement, options: { strict: boolean }) {
    const container = document.getElementById("root");
    if (!container) throw new Error("Missing Soap application root.");

    const stopPreferences = installPreferences();
    const root = createRoot(container);
    const content = <><ModulePalette /><RecoveryNotice />{app}</>;
    root.render(options.strict ? <StrictMode>{content}</StrictMode> : content);

    if (import.meta.hot) import.meta.hot.dispose(() => {
        root.unmount();
        stopPreferences();
    });
}
