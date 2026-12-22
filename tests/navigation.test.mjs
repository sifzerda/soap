import test from "node:test";
import assert from "node:assert/strict";
import {destination,navigateButtons} from "../src/utils/navigationKeys.ts";

test("horizontal arrows move focus and wrap at either end",()=>{
    assert.equal(destination("ArrowLeft",0,4),3);
    assert.equal(destination("ArrowRight",3,4),0);
    assert.equal(destination("ArrowRight",1,4),2);
    assert.equal(destination("ArrowDown",0,4),null);
});
test("vertical sidebar uses up and down plus Home and End",()=>{
    assert.equal(destination("ArrowUp",0,7,true),6);
    assert.equal(destination("ArrowDown",6,7,true),0);
    assert.equal(destination("ArrowLeft",2,7,true),null);
    assert.equal(destination("Home",3,7,true),0);
    assert.equal(destination("End",1,7,true),6);
});
test("activation, text input and tabbing are left to the browser",()=>{
    for (const key of ["Tab","Escape","Enter"," ","a"]) assert.equal(destination(key,1,4),null);
    assert.equal(destination("Home",-1,0),null);
    assert.equal(destination("End",4,4),null);
});
test("button handler skips disabled controls and ignores modified keys and inputs",()=>{
    const previous = globalThis.HTMLButtonElement;
    try {
        let focus=0,handled=0;
        globalThis.HTMLButtonElement=class { focus(){focus++;} };
        const target=new HTMLButtonElement();
        const next=new HTMLButtonElement();
        const currentTarget={dataset:{},querySelectorAll(selector){
            assert.equal(selector,":scope > button:enabled");
            return [target,next];
        }};
        const event={currentTarget,target,key:"ArrowRight",preventDefault(){handled++;}};
        for(const flag of ["altKey","shiftKey","metaKey","ctrlKey","defaultPrevented"]) navigateButtons({...event,[flag]:true});
        navigateButtons({...event,target:{}});
        assert.equal(handled,0);
        navigateButtons(event);
        assert.equal(handled,1);
        assert.equal(focus,1);
    } finally {
        if (previous===undefined) delete globalThis.HTMLButtonElement;
        else globalThis.HTMLButtonElement=previous;
    }
});
