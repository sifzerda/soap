import spritzLogo from "../../assets/modules/spritz.webp";
import ModuleLogo from "./ModuleLogo";

export default function SpritzLogo({ size }: { size: number }) {
    return <ModuleLogo tone="spritz" src={spritzLogo} size={size} />;
}
