import { publicKey } from "./update-manifest.mjs";

export const editions = [
    {id:"shield",product:"Soap Shield",asset:"Soap-x64-setup.exe",feed:"latest.json"},
    {id:"combined",product:"Soap",asset:"Soap-Combined-x64-setup.exe",feed:"latest-combined.json"}
];

export function releaseManifest(version, signature, id, notes, key) {
    const edition = editions.find(e=>e.id===id);
    if (!edition || typeof notes !== "string" || !notes.trim() || notes.length>4000 || notes.includes("\0"))
        throw Error("Choose a supported edition and 1–4000 characters of release notes.");
    if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
        throw Error("Use a stable release version.");
    const sig = signature.trim();
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(sig)) throw Error("Malformed release signature.");
    const lines = Buffer.from(signature.trim(),"base64").toString().trim().split(/\r?\n/);
    const pub = Buffer.from(Buffer.from(publicKey(key),"base64").toString().trim().split(/\r?\n/)[1],"base64");
    const packet = Buffer.from(lines[1] ?? "","base64");
    if (!lines[0].startsWith("untrusted comment:") || lines.length!==4 || packet.length!==74 || !lines[2].startsWith("trusted comment:") ||
        Buffer.from(lines[3],"base64").length!==64 || !packet.subarray(2,10).equals(pub.subarray(2,10)))
        throw Error("Malformed signature or signing key ID differs from the configured public key.");
    const url = "https://github.com/sifzerda/soap/releases/download/v"+version+"/"+edition.asset;
    return {version, notes:notes.trim(), platforms:{"windows-x86_64":{signature:sig,url}}};
}
