// What the tank needs (tank.ts: the list of fish before they join, the visitor's own fish when its answer did not
// come), asked until it comes: each failure is told, then it is asked again a little later, a few times, and whenever
// the network comes back; what the tank cannot swim without, slowly after that, while the page shows. One request at
// a time.

/** When it cannot be had: how many times it is asked again, and how long after, in milliseconds. */
const RETRIES = 2;
const RETRY_WAIT = 10_000;
/** Past those, asked `slowly`: the first wait, in milliseconds, each next one twice as long, up to the longest. A tab
 * left open on the list's error comes back once the store does: about 7 tries its first hour (the 3 quick ones, then
 * at about 2, 6, 14 and 30 minutes), 2 an hour after, none while hidden; each of the tank's tries is 2 or 3 requests
 * (the list, `/api/me`, the linked number: tank.ts). */
const SLOW_WAIT = 2 * 60_000;
const SLOW_WAIT_MAX = 30 * 60_000;

interface Asking {
    /** Runs on each failure. */
    failed?: () => void;
    /** Its answer failed once already, elsewhere: the first ask waits as a retry does, and counts as one. */
    failedOnce?: boolean;
    /** Past the retries, asked again slowly for as long as the page stays open (SLOW_WAIT); a try due while the page is
     * hidden waits until it shows. */
    slowly?: boolean;
}

/** Asks `load` until it brings an answer, handed to `loaded`. */
export function keepLoading<T>(
    load: () => Promise<T>,
    loaded: (answer: T) => void,
    { failed, failedOnce = false, slowly = false }: Asking = {}
): void {
    let done = false;
    let loading = false;
    let tries = 0;
    let retry = 0;
    // The network came back while it was asked: asked again once that request ends, if it failed
    let backOnline = false;
    // A slow try came due while the page was hidden: asked once it shows
    let due = false;
    const again = () => {
        tries += 1;
        if (tries <= RETRIES) retry = window.setTimeout(ask, RETRY_WAIT);
        else if (slowly)
            retry = window.setTimeout(askShown, Math.min(SLOW_WAIT * 2 ** (tries - RETRIES - 1), SLOW_WAIT_MAX));
    };
    const askShown = () => {
        if (document.hidden) due = true;
        else ask();
    };
    const ask = () => {
        if (done || loading) return;
        loading = true;
        due = false;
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
    if (slowly)
        document.addEventListener('visibilitychange', () => {
            if (due && !document.hidden) ask();
        });
}
