import RecoveryNotice from "../src/RecoveryNotice";
import { createRoot } from "react-dom/client";
import Spritz from "./Spritz";
import "./spritz.css";

createRoot(document.getElementById("root")!).render(<><RecoveryNotice /><Spritz /></>);
