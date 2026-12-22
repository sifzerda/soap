export function appendStarter(draft: string, starterRules: string) {
    if (/\bSoap_PDF_(OpenAction_With_Script|Embedded_File_With_Launch)\b/.test(draft))
        throw Error("A starter rule name is already present. Check the draft first.");
    const next = draft.trim() ? draft + "\n\n" + starterRules : starterRules;
    if (new TextEncoder().encode(next).length > 65536) throw Error("The combined draft exceeds 64 KiB.");
    return next;
}
