export function publicKey(raw) {
    const text = raw.trim();
    const lines = Buffer.from(text, "base64").toString().trim().split(/\r?\n/);
    if (!/^[A-Za-z0-9+/]+=*$/.test(text) || lines.length !== 2 ||
        !lines[0].startsWith("untrusted comment:") || Buffer.from(lines[1], "base64").length !== 42)
        throw Error("Expected a Tauri public .pub file.");
    return text;
}

export function manifest(version, signature) {
    if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) throw Error("Use a stable release version.");
    const sig = signature.trim();
    if (!sig || !Buffer.from(sig, "base64").toString().startsWith("untrusted comment:"))
        throw Error("Missing or malformed Tauri signature.");
    return { version, platforms: { "windows-x86_64": {
        signature: sig,
        url: "https://github.com/sifzerda/soap/releases/download/v" + version + "/Soap-x64-setup.exe",
    } } };
}
