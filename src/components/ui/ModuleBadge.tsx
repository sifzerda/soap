import { lazy, Suspense } from "react";
import shieldLogo from "../../assets/modules/shield.webp";
import ModuleLogo from "./ModuleLogo";

// Match the combined app's lazy Spritz entry so Shield-only builds omit the spray asset.
const SpritzLogo = import.meta.env.VITE_SOAP_SUITE === "1" ? lazy(() => import("./SpritzLogo")) : null;

export default function ModuleBadge({ spritz = false, size = 32 }: { spritz?: boolean; size?: number }) {
    if (!spritz) return <ModuleLogo tone="shield" src={shieldLogo} size={size} />;
    if (!SpritzLogo) return null;
    return <Suspense fallback={<span aria-hidden style={{ width: size, height: size }} />}>
        <SpritzLogo size={size} />
    </Suspense>;
}
