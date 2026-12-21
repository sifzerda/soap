import { useState } from "react";
import Panel from "../ui/Panel";
import { sendNotice, useNotifications } from "../../store/notifications";

const options = [
    ["completed", "Scan completion"],
    ["findings", "Findings to review, including test files"],
    ["definitions", "ClamAV daily definition updates"],
] as const;

export default function NotificationSettings() {
    const preferences = useNotifications();
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    async function test() {
        setBusy(true);
        try {
            await sendNotice("test");
            setMessage("Sent to Windows. If nothing appears, check Notifications and Do not disturb.");
        } catch (error) {
            setMessage("Could not send the test. Try the installed Windows app. " + String(error));
        } finally {
            setBusy(false);
        }
    }
    return <Panel>
        <h2 className="mb-2 text-lg font-semibold">Windows notifications</h2>
        <p className="mb-4 text-sm text-muted">One alert per scan. Findings take priority and can appear after cancellation. File paths stay private.</p>
        {options.map(([key, label]) => <label key={key} className="mb-3 flex items-center gap-3 text-sm">
            <input type="checkbox" checked={preferences[key] === true}
                onChange={event => useNotifications.setState({ [key]: event.target.checked })} />
            {label}
        </label>)}
        <button disabled={busy} onClick={test} className="rounded-lg border border-border px-4 py-2 text-sm">
            {busy ? "Sending…" : "Send test notification"}
        </button>
        <p role="status" className="mt-2 text-sm text-muted">{message}</p>
    </Panel>;
}
