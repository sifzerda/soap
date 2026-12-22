import { useState } from "react";
import type { ArchiveStats } from "../../types/scanner";

const formats = { Zip: "ZIP", Rar: "RAR", SevenZip: "7z", Other: "Other" };

export default function ArchiveCoverage({ data }: { data?: ArchiveStats }) {
    const [filter, setFilter] = useState("");
    const [expanded, setExpanded] = useState(false);
    if (!data?.total) return null;
    const incomplete = data.encrypted + data.limited + data.unchecked;
    const visible = expanded && filter ? data.details.filter(row => filter === row.status) : data.details;
    return <section className="mt-5 space-y-3 border-t border-border pt-4 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
            <strong>Archive candidates · {data.total}</strong>
            {incomplete > 0 && <span className="text-amber-400">{incomplete} incomplete</span>}
        </div>
        <p>{data.matches} matches · {data.noMatch} no match · {data.encrypted} encrypted · {data.limited} limited · {data.unchecked} unchecked</p>
        <p className="text-xs leading-5 text-muted">ClamAV reports a result for the outer file. A no-match response cannot confirm that all members were inspected. Nested files depend on engine settings and available decoders.</p>
        {!!data.details.length && <details open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
            <summary className="cursor-pointer text-accent">Archive evidence · {data.details.length} of {data.total} recorded</summary>
            {expanded && <>
                <select aria-label="Archive outcome" className="my-3 rounded border border-border bg-panel p-2" value={filter} onChange={e => setFilter(e.target.value)}>
                    <option value="">All recorded outcomes</option>
                    {["Match","Encrypted","Limit reached","Unchecked","No match"].map(s => <option key={s}>{s}</option>)}
                </select>
                <ul className="max-h-72 divide-y divide-border overflow-y-auto">
                    {!visible.length && <li>No recorded details for this filter.</li>}
                    {visible.map((row,i) => <li className="selectable break-all py-2" key={i}>
                        <strong>{formats[row.format]} · {row.status}</strong>
                        <span className="ml-2 text-xs text-muted">{row.byHeader ? "File header" : row.format === "Other" ? "Engine alert" : "Filename only"}</span>
                        <p><bdi>{row.path}</bdi></p><p className="text-xs text-muted">{row.evidence}</p>
                    </li>)}
                </ul>
            </>}
        </details>}
    </section>;
}
