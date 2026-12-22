import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "zustand/vanilla";
import { pollWhile } from "../src/utils/pollWhile.ts";

function clock(t) {
    const timers = new Map();
    let id = 0;
    const target = new EventTarget();
    function add(tick, delay) {
        timers.set(++id, { tick, delay });
        return id;
    }
    const clear = handle => timers.delete(handle);
    const previous = globalThis.window;
    globalThis.window = Object.assign(target, {
        setTimeout: add, setInterval: add, clearTimeout: clear, clearInterval: clear,
    });
    t.after(() => {
        if (previous === undefined) delete globalThis.window;
        else globalThis.window = previous;
    });
    return {
        ids: () => [...timers.keys()],
        delays: () => [...timers.values()].map(timer => timer.delay),
        wake: () => target.dispatchEvent(new Event("soap-background-tick")),
        run: delay => [...timers.values()].find(timer => timer.delay === delay).tick(),
    };
}

test("disabled schedules sleep, re-enable once and retain their timers on unrelated changes", t => {
    const time = clock(t);
    const state = createStore(() => ({ enabled: false, progress: 0 }));
    let calls = 0;
    const stop = pollWhile(state.subscribe, () => state.getState().enabled, () => calls++,
        { initial: 7000, interval: 15000, background: true });
    assert.deepEqual(time.ids(), []);
    time.wake();
    assert.equal(calls, 0);
    state.setState({ enabled: true });
    assert.deepEqual(time.delays(), [7000, 15000]);
    const ids = time.ids();
    state.setState({ progress: 1 });
    assert.deepEqual(time.ids(), ids);
    time.run(7000);
    time.run(15000);
    time.wake();
    assert.equal(calls, 3);
    state.setState({ enabled: false });
    assert.deepEqual(time.ids(), []);
    time.wake();
    assert.equal(calls, 3);
    state.setState({ enabled: true });
    time.wake();
    assert.equal(calls, 4);
    stop();
    stop();
    state.setState({ enabled: false });
    state.setState({ enabled: true });
    time.wake();
    assert.deepEqual(time.ids(), []);
    assert.equal(calls, 4);
});

test("foreground-only checks ignore tray ticks and can stop during their own callback", t => {
    const time = clock(t);
    const state = createStore(() => ({ release: false }));
    const mount = () => pollWhile(state.subscribe, () => !state.getState().release,
        () => state.setState({ release: true }), { initial: 5000, interval: 60000 });
    mount()();
    const stop = mount();
    time.wake();
    assert.deepEqual(time.delays(), [5000, 60000]);
    time.run(5000);
    assert.deepEqual(time.ids(), []);
    stop();
});

import { definitionDisplay } from "../src/utils/definitionSchedule.ts";

test("definition display wakes only for the next pending status change", () => {
    const built = 1000, due = 2000, boundary = built + 72 * 3600000;
    assert.deepEqual(definitionDisplay(1100, built, due), { stale: false, dueNow: false, next: due });
    assert.deepEqual(definitionDisplay(due, built, due), { stale: false, dueNow: true, next: boundary + 1 });
    assert.equal(definitionDisplay(boundary, built, null).stale, false);
    assert.deepEqual(definitionDisplay(boundary + 1, built, null), { stale: true, dueNow: false, next: Infinity });
    assert.equal(definitionDisplay(1100, undefined, null).next, Infinity);
    assert.equal(definitionDisplay(1100, undefined, 0).dueNow, true);
});
