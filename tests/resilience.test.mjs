import test from "node:test";
import assert from "node:assert/strict";
import { tracked, pending } from "../src/utils/interruption.ts";

test("only pending work is marked, without storing scan paths", async () => {
    const map = new Map([["soap-settings","keep"]]);
    const storage = { get length(){return map.size}, key:i=>[...map.keys()][i], setItem:(k,v)=>map.set(k,v), removeItem:k=>map.delete(k) };
    const old = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
    Object.defineProperty(globalThis,"localStorage",{configurable:true,value:storage});
    try {
        await tracked("scan", async () => {
            assert.equal(pending(storage).length,1);
            await assert.rejects(tracked("cleanup", async () => {
                assert.equal(pending(storage).length,2);
                throw Error("failed");
            }), /failed/);
            assert.equal(pending(storage).length,1);
        });
        assert.deepEqual([...map],[["soap-settings","keep"]]);
        storage.setItem = () => {throw Error("quota")};
        assert.equal(await tracked("scan",async()=>42),42);
    } finally {
        if (old) Object.defineProperty(globalThis,"localStorage",old);
        else delete globalThis.localStorage;
    }
});
