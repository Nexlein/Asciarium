// The snails and the shrimps on the sand (crawler.ts), on made-up elements whose time the tests move on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seeded } from '../../world/chance.ts';
import { startCrawler } from './crawler.ts';
import { FREE, Part, placeOf, play } from '../fixture.ts';
import type { Grazer, Morsel } from './grazing.ts';

vi.stubGlobal('document', { documentElement: { classList: { contains: () => false } } });

const [WIDE, CELL, REACH] = [42, 7, 14];
/** Where it stands: its left, on sand that rises to the right. */
const FOOT = { x: 700, y: -20 };
const sand = (x: number) => -x / 35;
const SPEED = [10, 20] as const;

/** A crawler on that sand, facing left or right, held where it is or not. */
function crawler(isLeftward = false, isHeld = false, left = FOOT.x) {
    const element = new Part();
    const way = Array.from({ length: 240 }, (_, col) => ({ x: (col - 20) * CELL, y: sand((col - 20) * CELL) }));
    const drawn = { foot: { x: left, y: sand(left) }, isLeftward, wide: WIDE, reach: REACH, way };
    const walker = startCrawler(
        { ...drawn, element: element as unknown as HTMLElement },
        { round: 20_000, speed: SPEED },
        () => isHeld
    );
    return { walker, element, parts: [element] };
}
/** Where its middle is now, across the floor, and how high its foot. */
const standing = ({ element }: { element: Part }, left = FOOT.x) => {
    const { x, y } = placeOf(element);
    return { x: left + x + WIDE / 2, y: sand(left) + y };
};
/** Whether it is drawn turned the other way. */
const isTurned = ({ element }: { element: Part }) =>
    String(element.live[0]!.keyframes[0]!.transform).includes('scaleX');

/** A crumb on the sand, so far from its middle where it stands. */
const crumb = (id: number, off: number, up = 0): Morsel => {
    const x = FOOT.x + WIDE / 2 + off;
    return { id, x, y: sand(x - WIDE / 2) - up };
};
const draws = (at: number) => vi.mocked(Math.random).mockImplementation(seeded(at));
const SEEDS = Array.from({ length: 60 }, (_, seed) => seed + 1);

describe('a snail or a shrimp', () => {
    beforeEach(() => void vi.spyOn(Math, 'random'));
    afterEach(() => void vi.restoreAllMocks());

    it('roams a little way the way it faces and back, from another point of its round each time', () => {
        const reaches = new Set<string>();
        const starts = SEEDS.map((at) => {
            draws(at);
            const one = crawler(at % 2 === 0);
            const from = standing(one).x;
            const places: number[] = [];
            play(one, [], 20, () => (places.push(standing(one).x - FOOT.x - WIDE / 2), false));
            const [least, most] = [Math.min(...places), Math.max(...places)];
            expect(at % 2 === 0 ? most : least).toBeCloseTo(0, 0);
            expect(most - least).toBeGreaterThan(REACH * 0.45);
            expect(most - least).toBeLessThan(REACH + 0.5);
            expect(isTurned(one)).toBe(false);
            reaches.add((most - least).toFixed(0));
            return from.toFixed(0);
        });
        expect(new Set(starts).size).toBeGreaterThan(8);
        // Nor as far
        expect(reaches.size).toBeGreaterThan(4);
    });

    it('draws each round anew: how far it goes, and how long it rests at each end', () => {
        draws(3);
        const one = crawler();
        const rounds = Array.from({ length: 12 }, () => {
            const { keyframes } = one.element.live[0]!;
            play(one, [], 20.05);
            return keyframes;
        });
        const drawn = (each: (keyframes: Keyframe[]) => unknown) => new Set(rounds.map(each)).size;
        expect(drawn((places) => places[2]!.transform)).toBeGreaterThan(6);
        expect(drawn((places) => places[1]!.offset)).toBeGreaterThan(6);
        // Each from where the last one ended
        expect(drawn((places) => places[0]!.transform)).toBe(1);
        expect(one.element.live).toHaveLength(1);
    });

    it('creeps along the sand to a crumb near it, turned its way, with no jump, and eats it there', () => {
        const got = SEEDS.filter((at) => {
            draws(at);
            const [isLeftward, off] = [at % 2 === 0, at % 3 === 0 ? -100 : 100];
            const one = crawler(isLeftward);
            let was = standing(one);
            let due = 0;
            const left = play(one, [crumb(1, off)], 20, ({ eaten, awaited, at: now }) => {
                if (awaited.length > 0) {
                    due = now + awaited[0]!.seconds;
                    expect(isTurned(one)).toBe(off < 0 !== isLeftward);
                }
                const place = standing(one);
                expect(Math.abs(place.x - was.x)).toBeLessThan(2);
                expect(place.y).toBeCloseTo(sand(place.x - WIDE / 2), 0);
                was = place;
                if (eaten.length > 0) expect(now).toBeLessThanOrEqual(due);
                return eaten.length > 0;
            });
            return left.length === 0;
        });
        expect(got.length).toBeGreaterThan(SEEDS.length * 0.55);
        // Not always: it has a mind of its own
        expect(got.length).toBeLessThan(SEEDS.length);
    });

    it('goes on to the next, the nearest first, be it behind it, then roams on from there', () => {
        let count = 0;
        for (const at of SEEDS) {
            draws(at);
            const one = crawler();
            const order: number[] = [];
            const left = play(one, [crumb(1, 90), crumb(2, -40)], 40, ({ eaten }) => (order.push(...eaten), false));
            if (left.length > 0) continue;
            count++;
            expect(order).toEqual([2, 1]);
            const places: number[] = [];
            play(one, [], 25, () => (places.push(standing(one).x - crumb(1, 90).x), false));
            expect(Math.min(...places)).toBeGreaterThanOrEqual(-1);
            expect(Math.max(...places)).toBeGreaterThan(REACH * 0.45);
            expect(Math.max(...places)).toBeLessThan(REACH + 0.5);
        }
        expect(count).toBeGreaterThan(SEEDS.length * 0.5);
    });

    it('leaves those too far off, and those up on a rock, which keep it from no other', () => {
        const eaten = SEEDS.map((at) => {
            draws(at);
            const all = [crumb(1, 700), crumb(2, 40, 40), crumb(3, 90)];
            const left = play(crawler(), all, 40).map(({ id }) => id);
            expect(left).toEqual(expect.arrayContaining([1, 2]));
            return left.length === 2;
        });
        expect(eaten.filter(Boolean).length).toBeGreaterThan(SEEDS.length * 0.5);
    });

    it('notices them from as far as it does, and creeps as fast as it likes', () => {
        const seen = SEEDS.map((at) => {
            draws(at);
            let seconds = 0;
            play(crawler(), [crumb(1, 220)], 1, ({ awaited: [first] }) => ((seconds = first?.seconds ?? 0), true));
            return seconds;
        });
        const called = seen.filter((seconds) => seconds > 0);
        expect(called.length).toBeGreaterThan(SEEDS.length * 0.15);
        expect(called.length).toBeLessThan(SEEDS.length * 0.7);
        expect(new Set(called.map((seconds) => seconds.toFixed(0))).size).toBeGreaterThan(4);
    });

    it.each([0.4, 1, 1.8])(
        'keeps the crumbs where it stands, or goes, from one %d times as wide: neither ends up on top of the other',
        (times) => {
            const [other, apart] = [WIDE * times, (WIDE + WIDE * times) / 2];
            const kept = (walker: Grazer, at: number) =>
                [at, at + apart - 1, at + apart + 1].map((off) => walker.keeps(crumb(1, off), other));
            for (const at of SEEDS) {
                draws(at);
                const { walker } = crawler();
                expect(kept(walker, 0)).toEqual([true, true, false]);
                const { awaited } = walker.graze([crumb(4, 90)], FREE);
                if (awaited.length > 0) expect(kept(walker, 90)).toEqual([true, true, false]);
            }
        }
    );

    it('eats a crumb kept from it where it stands, and goes for none', () => {
        for (const at of SEEDS) {
            draws(at);
            const { walker } = crawler();
            const isKept = vi.fn(() => true);
            expect(walker.graze([crumb(1, 0), crumb(2, 90)], isKept)).toEqual({ eaten: [1], awaited: [] });
            for (const [, wide] of isKept.mock.calls as unknown as [Morsel, number][]) expect(wide).toBe(WIDE);
        }
    });

    it('stays wholly in sight: by a side, it goes as near a crumb as it may, and roams back in from there', () => {
        // The last places of its sand, on each side; it starts further in than where it goes
        const [least, most] = [-20 * CELL, 219 * CELL];
        let ate = 0;
        for (const at of SEEDS) {
            draws(at);
            const isLeft = at % 2 === 0;
            const from = isLeft ? least + 50 : most - 50;
            const one = crawler(at % 4 > 1, false, from);
            // Off its middle there: within its reach, and out of it
            const [near, beyond] = [14, 19].map((off, id) => {
                const x = isLeft ? least + WIDE / 2 - off : most + WIDE / 2 + off;
                return { id, x, y: sand(isLeft ? least : most) };
            }) as [Morsel, Morsel];
            const places: number[] = [];
            const left = play(one, [near, beyond], 60, () => (places.push(standing(one, from).x - WIDE / 2), false));
            expect(Math.min(...places)).toBeGreaterThanOrEqual(least - 0.1);
            expect(Math.max(...places)).toBeLessThanOrEqual(most + 0.1);
            expect(left).toContain(beyond);
            if (left.includes(near)) continue;
            ate++;
            // Not stuck by the side from then on
            const after = places.slice(-600);
            expect(Math.max(...after) - Math.min(...after)).toBeGreaterThan(REACH * 0.45);
        }
        expect(ate).toBeGreaterThan(SEEDS.length / 3);
    });

    it('waits where it is on a floor held still, on its way to a crumb too, till let go', () => {
        for (const at of SEEDS) {
            draws(at);
            const { walker, element } = crawler(false, true);
            walker.graze([crumb(1, 60)], FREE);
            expect(element.live.map(({ playState }) => playState)).toEqual(['paused']);
            walker.hold(false);
            expect(element.live.map(({ playState }) => playState)).toEqual(['running']);
            walker.stop();
            expect(element.live).toEqual([]);
        }
    });
});
