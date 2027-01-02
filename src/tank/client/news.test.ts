import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIST_CACHE } from '../../../server/rules.ts';
import type { Fish } from '../../../shared/fish.ts';
import { ordinary } from '../../../tests/fixtures.ts';
import { ALONE_AFTER, createNews, NEWS_WAIT } from './news.ts';

const [SHORTEST, LONGEST] = NEWS_WAIT;

let page: EventTarget;
beforeEach(() => {
    page = new EventTarget();
    vi.stubGlobal('document', page);
});
afterEach(() => {
    vi.unstubAllGlobals();
});

/** The asking, each wait drawn at `draw` of its range, and its frames, `seconds` after the page opened. */
function start(draw = 0) {
    const ask = vi.fn<() => Promise<Fish[]>>().mockResolvedValue(ordinary(3));
    const news = createNews(ask, () => draw);
    const frame = async (seconds: number) => {
        const heard = news.frame(seconds * 1000);
        // Its answer in
        await new Promise((done) => setTimeout(done));
        return heard;
    };
    return { ask, frame };
}

describe('the list asked again', () => {
    it.each([
        ['at the soonest', 0, SHORTEST],
        ['at the latest', 1, LONGEST]
    ])('comes %s after the last answer, handed over once, by the next frame', async (_label, draw, wait) => {
        const { ask, frame } = start(draw);
        await frame(5);
        await frame(5 + wait - 0.1);
        expect(ask).not.toHaveBeenCalled();
        expect(await frame(5 + wait)).toBeUndefined();
        expect(ask).toHaveBeenCalledTimes(1);
        const answered = 5 + wait + 1;
        expect(await frame(answered)).toEqual(ordinary(3));
        expect(await frame(answered + wait - 0.1)).toBeUndefined();
        expect(ask).toHaveBeenCalledTimes(1);
        await frame(answered + wait);
        expect(ask).toHaveBeenCalledTimes(2);
    });

    it('waits longer than the edge keeps a list, so none is older than the one before it (School.hear)', () => {
        const kept = [...LIST_CACHE.matchAll(/(?:s-maxage|stale-while-revalidate)=(\d+)/g)].map(([, s]) => Number(s));
        expect(kept).toHaveLength(2);
        expect(SHORTEST).toBeGreaterThan(kept[0]! + kept[1]!);
    });

    it('is asked for once at a time, however slow the answer', async () => {
        const { ask, frame } = start();
        ask.mockReturnValue(new Promise(() => {}));
        await frame(0);
        for (const seconds of [60, 200, 500]) await frame(seconds);
        expect(ask).toHaveBeenCalledTimes(1);
    });

    it('waits twice as long after each failure in a row, up to sixteen times, as before once it answers', async () => {
        const { ask, frame } = start();
        ask.mockRejectedValue(new Error('down'));
        let now = 0;
        await frame(now);
        for (const wait of [1, 2, 4, 8, 16, 16].map((times) => times * SHORTEST)) {
            page.dispatchEvent(new Event('keydown'));
            const before = ask.mock.calls.length;
            await frame(now + wait - 0.1);
            expect(ask.mock.calls.length).toBe(before);
            now += wait;
            page.dispatchEvent(new Event('keydown'));
            await frame(now);
            expect(ask.mock.calls.length).toBe(before + 1);
            // The next wait starts at the next frame
            await frame(now);
        }
        ask.mockResolvedValue([]);
        now += 16 * SHORTEST;
        page.dispatchEvent(new Event('keydown'));
        await frame(now);
        await frame(now);
        const answered = ask.mock.calls.length;
        await frame(now + SHORTEST);
        expect(ask.mock.calls.length).toBe(answered + 1);
    });

    it.each(['pointermove', 'pointerdown', 'keydown', 'visibilitychange'])(
        'stops once the page is left alone, and comes at once after a %s',
        async (sign) => {
            const { ask, frame } = start();
            await frame(0);
            // No frame while the page is hidden: the next one comes long after
            expect(await frame(ALONE_AFTER)).toBeUndefined();
            expect(ask).not.toHaveBeenCalled();
            page.dispatchEvent(new Event(sign));
            await frame(ALONE_AFTER + 1);
            expect(ask).toHaveBeenCalledTimes(1);
        }
    );
});
