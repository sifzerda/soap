export const labels: Record<string,string>;
export type Plan = {version:number;kind:string;days:number|null;protect:string[]};
export function preview(plan:Plan,now?:number): {plan:Plan;cutoff:number|null;text:string};
