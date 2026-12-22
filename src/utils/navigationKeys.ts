import type { KeyboardEvent } from "react";

export function destination(key:string,index:number,count:number,vertical=false) {
    if (index<0 || index>=count) return null;
    if (key==="Home") return 0;
    if (key==="End") return count-1;
    if (key===(vertical?"ArrowDown":"ArrowRight")) return (index+1)%count;
    if (key===(vertical?"ArrowUp":"ArrowLeft")) return (index+count-1)%count;
    return null;
}

export function navigateButtons(event:KeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !(event.target instanceof HTMLButtonElement)) return;
    const group=event.currentTarget;
    const buttons=Array.from(group.querySelectorAll<HTMLButtonElement>(":scope > button:enabled"));
    const next=destination(event.key,buttons.indexOf(event.target),buttons.length,group.dataset.axis==="vertical");
    if (next===null) return;
    event.preventDefault();
    buttons[next].focus();
}
