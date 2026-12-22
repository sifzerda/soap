import { readFileSync, writeFileSync, renameSync, lstatSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const profile = {
    ScanArchive: "yes", HeuristicAlerts: "yes", AlertEncryptedArchive: "yes",
    AlertExceedsMax: "yes", MaxScanSize: "256M", MaxFileSize: "100M",
    MaxFiles: "5000", MaxRecursion: "8", MaxScanTime: "45000",
};
function numeric(key, text) {
    const match = /^(\d+)([KMG]?)$/i.exec(text);
    if (!match || (match[2] && !["MaxScanSize","MaxFileSize"].includes(key)))
        throw Error("Check the existing value of " + key + " manually.");
    const bytes = Number(match[1]) * 1024 ** ["","K","M","G"].indexOf(match[2].toUpperCase());
    if (!Number.isSafeInteger(bytes)) throw Error("Invalid " + key);
    return bytes;
}

export function plan(input) {
    const newline = input.includes("\r\n") ? "\r\n" : "\n";
    const lines = input.split(/\r?\n/);
    const pending = new Set(Object.keys(profile));
    const changes = [];
    const local = new Map();
    for (const [i,line] of lines.entries()) {
        const [raw, value, ...extra] = line.trim().split(/\s+/);
        const name = raw.toLowerCase();
        if (!name || name.startsWith("#")) continue;
        if (["include", "example"].includes(name)) throw Error("Use a standalone, configured clamd.conf.");
        if (["tcpaddr","tcpsocket","foreground"].includes(name)) {
            if (local.has(name)) throw Error("Duplicate " + raw);
            local.set(name,value);
        }
        const key = Object.keys(profile).find(k => k.toLowerCase() === name);
        if (!key) continue;
        if (!pending.delete(key) || !value || (extra.length && !extra[0].startsWith("#")))
            throw Error("Check duplicate or ambiguous setting " + key);
        const target = profile[key];
        if (target === "yes") {
            if (/^(yes|on|1|true)$/i.test(value)) continue;
        } else {
            const limit = numeric(key, value);
            if (limit > 0 && limit <= numeric(key, target)) continue;
        }
        lines[i] = key + " " + target;
        changes.push(lines[i]);
    }
    if (local.get("tcpaddr") !== "127.0.0.1" || local.get("tcpsocket") !== "3310" || local.get("foreground") !== "yes")
        throw Error("Expected Soap's managed loopback configuration. No changes made.");
    for (const key of pending) {
        const line = key + " " + profile[key];
        changes.push(line);
        lines.push(line);
    }
    return { changes, output: changes.length ? lines.join(newline) + newline : input };
}

export function configure(file, apply) {
    if (!lstatSync(file).isFile()) throw Error("A regular clamd.conf is required.");
    const original = readFileSync(file);
    const text = original.toString("utf8");
    if (!Buffer.from(text).equals(original)) throw Error("Expected UTF-8 configuration.");
    const { changes, output } = plan(text);
    if (!apply || !changes.length) return { changes };
    const suffix = randomUUID();
    const backup = file + "." + suffix + ".bak";
    const temp = file + "." + suffix + ".tmp";
    writeFileSync(backup, original, { flag:"wx", mode:0o600 });
    writeFileSync(temp, output, { flag:"wx", mode:0o600 });
    try {
        if (!readFileSync(file).equals(original)) throw Error("Configuration changed. Retry.");
        renameSync(temp,file);
    } catch (e) { unlinkSync(temp); throw e; }
    return { changes, backup };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        if (!process.env.LOCALAPPDATA) throw Error("Run on Windows under the Soap user account.");
        const file = join(process.env.LOCALAPPDATA, "Soap", "ClamAV", "clamd.conf");
        const { changes, backup } = configure(file, process.argv.includes("--apply"));
        console.log(file);
        if (!changes.length) console.log("Managed configuration already meets the archive profile.");
        else {
            console.log(changes.join("\n"));
            console.log(backup ? "Backup saved to " + backup + ". Restart the managed engine." :
                "Preview only. Stop Soap and its managed engine before running npm run archives:configure.");
        }
    } catch (error) { console.error(error.message); process.exitCode = 1; }
}
