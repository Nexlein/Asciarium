// The list of fish asked again while someone watches (docs/adr/0074-new-fish-come-in-as-they-are-made.md): a fish made
// elsewhere comes in without a reload (School.hear), one hidden or removed since goes. Asked from the tank's frames,
// which run only while the tank is on screen, the page visible and nothing holds it still, so a tab nobody sees asks
// for nothing; nor does one left alone. A failure is not said: the fish swim on, and it is asked again later.
import type { Fish } from '../../shared/fish.ts';
import { within } from './world/chance.ts';

/** Seconds between an answer and the next request, drawn between these; twice as long after each failure in a row, up
 * to `FAILURES_MOST` of them. The edge keeps the list 15 seconds (LIST_CACHE, server/rules.ts). */
export const NEWS_WAIT = [60, 120] as const;
const FAILURES_MOST = 4;
/** Seconds without a move, a press or a key after which nothing is asked, until the visitor is back. */
export const ALONE_AFTER = 600;

/** What tells that someone is there: a move, a press, a key, the tab shown again. */
const SIGNS = ['pointermove', 'pointerdown', 'keydown', 'visibilitychange'] as const;

export interface News {
    /** Asks for the list when its time comes, `now` in milliseconds: once a frame. The list that came in since the last
     * frame, if any. */
    frame(now: number): Fish[] | undefined;
}

export function createNews(ask: () => Promise<Fish[]>, random: () => number = Math.random): News {
    let due: number | undefined;
    let asking = false;
    let failures = 0;
    let answer: Fish[] | undefined;
    // Dated by the next frame, on its clock: no frame runs while the page is hidden
    let stirred = true;
    let stirredAt = 0;
    for (const sign of SIGNS)
        document.addEventListener(
            sign,
            () => {
                stirred = true;
            },
            { passive: true }
        );
    const load = async () => {
        asking = true;
        try {
            answer = await ask();
            failures = 0;
        } catch {
            failures = Math.min(failures + 1, FAILURES_MOST);
        }
        asking = false;
        due = undefined;
    };
    return {
        frame(now) {
            if (stirred) {
                stirred = false;
                stirredAt = now;
            }
            due ??= now + within(random, NEWS_WAIT) * 1000 * 2 ** failures;
            if (!asking && now >= due && now - stirredAt < ALONE_AFTER * 1000) void load();
            const heard = answer;
            answer = undefined;
            return heard;
        }
    };
}
