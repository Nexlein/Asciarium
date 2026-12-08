// What the tank needs (tank.ts: the list of fish before they join, the visitor's own fish when its answer did not
// come), asked until it comes: each failure is told, then it is asked again a little later, a few times, and whenever
// the network comes back. One request at a time.

/** When it cannot be had: how many times it is asked again, and how long after, in milliseconds. */
const RETRIES = 2;
const RETRY_WAIT = 10_000;

interface Asking {
    /** Runs on each failure. */
    failed?: () => void;
    /** Its answer failed once already, elsewhere: the first ask waits as a retry does, and counts as one. */
    failedOnce?: boolean;
}

/** Asks `load` until it brings an answer, handed to `loaded`. */
export function keepLoading<T>(
    load: () => Promise<T>,
    loaded: (answer: T) => void,
    { failed, failedOnce = false }: Asking = {}
): void {
    let done = false;
    let loading = false;
    let tries = 0;
    let retry = 0;
    // The network came back while it was asked: asked again once that request ends, if it failed
    let backOnline = false;
    const again = () => {
        tries += 1;
        if (tries <= RETRIES) retry = window.setTimeout(ask, RETRY_WAIT);
    };
    const ask = () => {
        if (done || loading) return;
        loading = true;
        clearTimeout(retry);
        // Only the request can fail: an error in `loaded` stays uncaught, so the console shows it
        void load()
            .then(
                (answer) => {
                    done = true;
                    loaded(answer);
                },
                () => {
                    failed?.();
                    again();
                }
            )
            .finally(() => {
                loading = false;
                if (!backOnline) return;
                backOnline = false;
                ask();
            });
    };
    if (failedOnce) again();
    else ask();
    window.addEventListener('online', () => {
        if (loading) backOnline = true;
        else ask();
    });
}
