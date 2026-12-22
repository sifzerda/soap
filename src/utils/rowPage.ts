const size = 25;

export function rowPage<T>(rows: readonly T[], requested: number) {
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const index = Math.min(pages - 1, Math.max(0, Math.trunc(requested) || 0));
    const start = index * size;
    return {index, pages, start, visible:rows.slice(start, start + size)};
}
