import { review, execute } from "./execute.mjs";
const get = id=>document.getElementById(id);
const input = get("input"), typed = get("confirm"), apply = get("apply"), check = get("review");
let snapshot;
function reset() {
    snapshot = null;
    typed.value = "";
    apply.disabled = true;
    get("details").hidden = true;
    get("result").textContent = "";
    get("summary").textContent = "";
}
input.oninput = reset;
typed.oninput = () => { apply.disabled = !snapshot || typed.value !== "CLEAR"; };
check.onclick = () => {
    reset();
    try {
        snapshot = review(input.value);
        get("summary").textContent = snapshot.text;
        get("details").hidden = false;
        typed.focus();
    } catch(e) { get("result").textContent = e instanceof SyntaxError ? "Invalid plan. Copy it again from Spritz." : e.message; }
};
apply.onclick = async () => {
    if (!snapshot || apply.disabled) return;
    const reviewed = snapshot, confirmation = typed.value;
    reset();
    input.disabled = check.disabled = true;
    get("result").textContent = "Waiting for Chrome. Keep this tab open.";
    try {
        get("result").textContent = await execute(chrome,reviewed,input.value,confirmation);
        input.value = "";
    } catch (e) { get("result").textContent = e.message; }
    finally { input.disabled = check.disabled = false; }
};
