import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import { drawGlow, sparksAlong, sparksRound } from './plankton.ts';

const SEEDS = Array.from({ length: 80 }, (_, seed) => seed + 1);
const PLAIN = { hue: 200, strays: 20, sparse: 1 };

describe('the plankton', () => {
    it('has a hue of its own each visit, from green to violet, more or less alike', () => {
        const glows = SEEDS.map((seed) => drawGlow(seeded(seed)));
        const hues = glows.map(({ hue }) => hue);
        expect(Math.min(...hues)).toBeGreaterThanOrEqual(150);
        expect(Math.max(...hues)).toBeLessThanOrEqual(285);
        expect(Math.max(...hues) - Math.min(...hues)).toBeGreaterThan(100);
        expect(new Set(glows.map(({ strays }) => strays.toFixed(0))).size).toBeGreaterThan(20);
    });

    it('is thick some visits, sparse others, along a way and in a burst', () => {
        const sparse = SEEDS.map((seed) => drawGlow(seeded(seed)).sparse);
        expect(Math.min(...sparse)).toBeGreaterThanOrEqual(0.7);
        expect(Math.max(...sparse)).toBeGreaterThan(Math.min(...sparse) * 1.8);
        const [from, to] = [
            { x: 0, y: 0 },
            { x: 4000, y: 0 }
        ];
        const [thick, thin] = [0.7, 1.4].map((of) => {
            const glow = { ...PLAIN, sparse: of };
            const along = sparksAlong(seeded(1), glow, from, to, 0).sparks.length;
            const bursts = SEEDS.map((seed) => sparksRound(seeded(seed), glow, from).length);
            return [along, bursts.reduce((sum, count) => sum + count, 0)];
        }) as [number[], number[]];
        for (const at of [0, 1]) expect(thick[at]! / thin[at]!).toBeCloseTo(2, 0);
    });

    it('has each spark at its brightest in its own time, soon, more or less clear', () => {
        const sparks = SEEDS.flatMap((seed) => sparksRound(seeded(seed), PLAIN, { x: 0, y: 0 }));
        const [peaks, clears] = [sparks.map(({ peak }) => peak), sparks.map(({ clear }) => clear)];
        expect(Math.min(...clears)).toBeGreaterThan(0.5);
        expect(Math.max(...clears)).toBeLessThanOrEqual(1);
        expect(Math.max(...clears) - Math.min(...clears)).toBeGreaterThan(0.4);
        expect(Math.min(...peaks)).toBeGreaterThan(0);
        expect(Math.max(...peaks)).toBeLessThanOrEqual(0.35);
        expect(Math.max(...peaks) - Math.min(...peaks)).toBeGreaterThan(0.2);
    });

    it('lights along the way through the water, near it, never two at the same step', () => {
        for (const seed of SEEDS) {
            const { sparks } = sparksAlong(seeded(seed), PLAIN, { x: 100, y: 300 }, { x: 500, y: 300 }, 10);
            // Four hundred pixels, a spark every 7 to 26 of them
            expect(sparks.length).toBeGreaterThanOrEqual(15);
            expect(sparks.length).toBeLessThanOrEqual(57);
            for (const { from, hue, lasts } of sparks) {
                expect(from.x).toBeGreaterThan(100 - 24);
                expect(from.x).toBeLessThan(500 + 24);
                expect(Math.abs(from.y - 300)).toBeLessThanOrEqual(24);
                expect(Math.abs(hue - 200)).toBeLessThanOrEqual(20);
                expect(lasts).toBeGreaterThan(0);
            }
        }
    });

    it('goes on from one move to the next: as many sparks for a way in ten moves as in one', () => {
        for (const seed of SEEDS) {
            const random = seeded(seed);
            let until = 5;
            let count = 0;
            for (let at = 0; at < 10; at++) {
                const [from, to] = [at, at + 1].map((k) => ({ x: 40 * k, y: 0 })) as [
                    { x: number; y: number },
                    { x: number; y: number }
                ];
                const along = sparksAlong(random, PLAIN, from, to, until);
                expect(along.until).toBeGreaterThanOrEqual(0);
                ({ until } = along);
                count += along.sparks.length;
            }
            const { sparks } = sparksAlong(seeded(seed), PLAIN, { x: 0, y: 0 }, { x: 400, y: 0 }, 5);
            expect(count).toBe(sparks.length);
        }
    });

    it('lights none where nothing moves', () => {
        const at = { x: 100, y: 100 };
        expect(sparksAlong(seeded(1), PLAIN, at, at, 3)).toEqual({ sparks: [], until: 3 });
    });

    it('bursts all round where the water is pressed, another burst each time', () => {
        const bursts = SEEDS.map((seed) => sparksRound(seeded(seed), PLAIN, { x: 0, y: 0 }));
        for (const sparks of bursts) {
            expect(sparks.length).toBeGreaterThanOrEqual(8);
            expect(sparks.length).toBeLessThanOrEqual(20);
            for (const { from } of sparks) expect(Math.hypot(from.x, from.y)).toBeLessThanOrEqual(64);
        }
        const all = bursts.flat();
        for (const side of [-1, 1])
            for (const axis of ['x', 'y'] as const)
                expect(all.filter(({ from }) => Math.sign(from[axis]) === side).length).toBeGreaterThan(all.length / 3);
        expect(new Set(bursts.map(({ length }) => length)).size).toBeGreaterThan(8);
    });
});
