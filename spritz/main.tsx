import { useState } from "react";
import { mountSoap } from "../src/mountSoap";
import Spritz from "./Spritz";
import "./spritz.css";

function StandaloneSpritz() {
    const [busy, setBusy] = useState(false);
    return <Spritz busy={busy} onBusy={setBusy} />;
}

mountSoap(<StandaloneSpritz />, { strict: false });
