import type { ReactNode } from "react";

interface Props {
    page: number;
    pages: number;
    onPage: (page: number) => void;
    buttonClass?: string;
    previous?: string;
    next?: string;
    children?: ReactNode;
}

// The host owns selection resets, layout and any page or range indicator.
export default function PageControls({
    page, pages, onPage, buttonClass, previous = "Previous", next = "Next", children,
}: Props) {
    if (pages <= 1) return null;
    return <>
        <button type="button" className={buttonClass} disabled={page <= 0}
            onClick={() => onPage(page - 1)}>{previous}</button>
        {children}
        <button type="button" className={buttonClass} disabled={page + 1 >= pages}
            onClick={() => onPage(page + 1)}>{next}</button>
    </>;
}
