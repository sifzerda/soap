interface Schedule {
    initial: number;
    interval: number;
    background?: boolean;
}

// Subscribe once. Changes to unrelated store fields must not reset the clock.
export function pollWhile(
    subscribe: (listener: () => void) => () => void,
    enabled: () => boolean,
    tick: () => void,
    schedule: Schedule,
) {
    let stop: (() => void) | undefined;
    let disposed = false;
    function sync() {
        if (disposed) return;
        if (!enabled()) {
            stop?.();
            stop = undefined;
            return;
        }
        if (stop) return;
        const initial = window.setTimeout(tick, schedule.initial);
        const timer = window.setInterval(tick, schedule.interval);
        if (schedule.background) window.addEventListener("soap-background-tick", tick);
        stop = () => {
            window.clearTimeout(initial);
            window.clearInterval(timer);
            if (schedule.background) window.removeEventListener("soap-background-tick", tick);
        };
    }
    const unsubscribe = subscribe(sync);
    sync();
    return () => {
        if (disposed) return;
        disposed = true;
        unsubscribe();
        stop?.();
        stop = undefined;
    };
}
