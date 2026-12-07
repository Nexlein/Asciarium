// What the tank needs before the fish join (tank.ts: the list of fish), asked until it comes: each failure is said,
// then it is asked again a little later, a few times, and whenever the network comes back. One request at a time.

/** When it cannot be had: how many times it is asked again, and how long after, in milliseconds. */
const RETRIES = 2;
const RETRY_WAIT = 10_000;

/** Asks `load` until it brings an answer, handed to `loaded`; `failed` runs on each failure. */
export function keepLoading<T>(load: () => Promise<T>, loaded: (answer: T) => void, failed: () => void): void {
    let done = false;
    let loading = false;
    let tries = 0;
    let retry = 0;
    // The network came back while it was asked: asked again once that request ends, if it failed
    let backOnline = false;
    const ask = () => {
        if (done || loading) return;
        loading = true;
        clearTimeout(retry);
        void load()
            .then((answer) => {
                done = true;
                loaded(answer);
            })
            .catch(() => {
                failed();
                tries += 1;
                if (tries <= RETRIES) retry = window.setTimeout(ask, RETRY_WAIT);
            })
            .finally(() => {
                loading = false;
                if (!backOnline) return;
                backOnline = false;
                ask();
            });
    };
    ask();
    window.addEventListener('online', () => {
        if (loading) backOnline = true;
        else ask();
    });
}
