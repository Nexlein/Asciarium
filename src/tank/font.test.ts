// The page's font waited for, though not for ever (src/tank/font.ts), on a made-up page whose files come when the test
// says. The browser test of a font that never comes is in e2e/tank-fish.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FONT_WAIT, fontIn, styledBy, wait } from './font.ts';

/** A stylesheet's link: its sheet once in. */
class Link extends EventTarget {
    sheet: object | null;
    constructor(sheet: object | null) {
        super();
        this.sheet = sheet;
    }
}

/** The page still loading: its stylesheets, each in or not, and the font's request, which the test ends. */
let sheets: Link[];
let font: PromiseWithResolvers<unknown[]>;
beforeEach(() => {
    vi.useFakeTimers();
    sheets = [new Link({})];
    font = Promise.withResolvers();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', {
        readyState: 'interactive',
        fonts: { load: () => font.promise },
        querySelectorAll: () => sheets
    });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

/** Whether this is done, all that waits on it told. */
const watch = (promise: Promise<unknown>) => {
    const seen = { done: false };
    void promise.then(() => (seen.done = true));
    return seen;
};

describe('the font', () => {
    it('is waited for until it is in, or cannot come', async () => {
        for (const end of [() => font.resolve([]), () => font.reject(new Error('offline'))]) {
            font = Promise.withResolvers();
            const seen = watch(fontIn('16px Mono', 'x'));
            await vi.advanceTimersByTimeAsync(FONT_WAIT - 1);
            expect(seen.done).toBe(false);
            end();
            await vi.advanceTimersByTimeAsync(0);
            expect(seen.done).toBe(true);
        }
    });

    it('is given up after FONT_WAIT, or once what it shares its wait with is done', async () => {
        const alone = watch(fontIn('16px Mono', 'x'));
        const shared = watch(fontIn('16px Mono', 'x', wait(1_000)));
        await vi.advanceTimersByTimeAsync(1_000);
        expect([alone.done, shared.done]).toEqual([false, true]);
        await vi.advanceTimersByTimeAsync(FONT_WAIT - 1_000);
        expect(alone.done).toBe(true);
    });
});

describe('the page styled', () => {
    it('is so once loaded', async () => {
        const seen = watch(styledBy(wait(FONT_WAIT)));
        await vi.advanceTimersByTimeAsync(1_000);
        expect(seen.done).toBe(false);
        window.dispatchEvent(new Event('load'));
        await vi.advanceTimersByTimeAsync(0);
        expect(seen.done).toBe(true);
    });

    it('is so with a file that hangs, past the wait, if its stylesheets are in; else still once loaded', async () => {
        const styled = watch(styledBy(wait(FONT_WAIT)));
        await vi.advanceTimersByTimeAsync(FONT_WAIT);
        expect(styled.done).toBe(true);
        sheets = [new Link({}), new Link(null)];
        const bare = watch(styledBy(wait(FONT_WAIT)));
        await vi.advanceTimersByTimeAsync(10 * FONT_WAIT);
        expect(bare.done).toBe(false);
        window.dispatchEvent(new Event('load'));
        await vi.advanceTimersByTimeAsync(0);
        expect(bare.done).toBe(true);
    });

    it('is so past the wait as soon as the last stylesheet is in, a font still on its way', async () => {
        const [first, last] = (sheets = [new Link(null), new Link(null)]) as [Link, Link];
        const seen = watch(styledBy(wait(FONT_WAIT)));
        for (const link of [first, last]) {
            await vi.advanceTimersByTimeAsync(FONT_WAIT);
            expect(seen.done).toBe(false);
            link.sheet = {};
            link.dispatchEvent(new Event('load'));
        }
        await vi.advanceTimersByTimeAsync(0);
        expect(seen.done).toBe(true);
    });
});
