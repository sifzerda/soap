export function useCachedResults(enabled: boolean, force: boolean, explorer = false) {
    return enabled === true && !force && !explorer;
}

export function missingVerdicts(hashed: number, live: number, reused = 0) {
    return Math.max(0, hashed - live - reused);
}
