import { useState, type ReactNode } from "react";
import { rowPage } from "../../utils/rowPage";

interface Props<T> {
    rows: readonly T[];
    label: string;
    children: (row: T, index: number) => ReactNode;
}

export default function PagedRows<T>({ rows, label, children }: Props<T>) {
    const [page, change] = useState(0);
    const {index, pages, start, visible} = rowPage(rows, page);
    return <>
        {pages > 1 && <nav aria-label={label} className="flex flex-wrap items-center gap-3 py-2">
            <button type="button" className="text-accent disabled:opacity-40" disabled={!index}
                onClick={() => change(index-1)}>Previous</button>
            <span role="status">{start+1}–{start+visible.length} of {rows.length}</span>
            <button type="button" className="text-accent disabled:opacity-40" disabled={index+1 >= pages}
                onClick={() => change(index+1)}>Next</button>
        </nav>}
        {visible.map((row, offset) => children(row, start + offset))}
    </>;
}
