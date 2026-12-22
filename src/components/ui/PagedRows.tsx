import PageControls from "./PageControls";
import { useState, type ReactNode } from "react";
import usePreferences from "../../store/usePreferences";
import { rowPage } from "../../utils/rowPage";

interface Props<T> {
    rows: readonly T[];
    label: string;
    children: (row: T, index: number) => ReactNode;
}

export default function PagedRows<T>({ rows, label, children }: Props<T>) {
    const [page, change] = useState(0);
    const size=usePreferences(s=>s.values.rows);
    const {index, pages, start, visible} = rowPage(rows, page, size);
    return <>
        {pages > 1 && <nav aria-label={label} className="flex flex-wrap items-center gap-3 py-2">
            <PageControls page={index} pages={pages} onPage={change} buttonClass="text-accent disabled:opacity-40">
                <span role="status">{start+1}–{start+visible.length} of {rows.length}</span>
            </PageControls>
        </nav>}
        {visible.map((row, offset) => children(row, start + offset))}
    </>;
}
