export const ages = [7,14,30,90];
export const sizes = [10,25,50];
export const scales = [100,110,120];
export const defaults = Object.freeze({scale:100, reduced:false, rows:25, system:7, cache:7, developer:30});
export type Preferences = { -readonly [K in keyof typeof defaults]: K extends "reduced" ? boolean : number };

export function preferences(input: unknown): Preferences {
    const p = (input && typeof input==="object" ? input : {}) as Partial<Preferences>;
    const pick = (value: unknown, options: number[], fallback: number) =>
        typeof value==="number" && options.includes(value) ? value : fallback;
    return {
        scale:pick(p.scale, scales, defaults.scale),
        reduced:p.reduced===true,
        rows:pick(p.rows, sizes, defaults.rows),
        system:pick(p.system, ages, defaults.system),
        cache:pick(p.cache, ages, defaults.cache),
        developer:pick(p.developer, ages, defaults.developer),
    };
}
export function cleanupDefaults(p: Preferences, developer:boolean, cache:boolean) {
    return {days:developer ? p.developer : cache ? p.cache : p.system, batch:p.rows};
}
export function resetSection(p: Preferences, cleanup:boolean) {
    const {system,cache,developer,scale,reduced,rows}=defaults;
    return cleanup ? {...p,system,cache,developer} : {...p,scale,reduced,rows};
}
