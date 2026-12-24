// The ink an octopus leaves (src/tank/passers/ink.ts) and the colours it takes (dye.ts).
import { describe, expect, it } from 'vitest';
import { tintsOf } from '../seabed/low-poly/tints.ts';
import { seeded } from '../world/chance.ts';
import { dyed } from './dye.ts';
import type { Paints } from './dye.ts';
import { inkCloud } from './ink.ts';
import { MIDWAY } from './parts.ts';
import type { Part } from './parts.ts';

const SEEDS = Array.from({ length: 60 }, (_, seed) => seed + 1);
const at = (seed: number, stroke: number) => inkCloud(seeded(seed))({ ...MIDWAY, stroke });
/** The furthest any of it is from its middle, and how large its puffs are together. */
function spreadOf(parts: readonly Part[]) {
    const edges = parts.flatMap((part) => (part.kind === 'hull' ? [part.outline] : []));
    return {
        far: Math.max(...edges.flat().map(([x, y]) => Math.hypot(x, y))),
        size: edges.reduce((sum, edge) => {
            const across = edge.map(([x]) => x);
            return sum + Math.max(...across) - Math.min(...across);
        }, 0)
    };
}
describe('a cloud of ink', () => {
    it('starts as one blot, spreads and grows as it thins, its puffs the same ones', () => {
        for (const seed of SEEDS) {
            const [first, half, last] = [0, 0.5, 1].map((stroke) => at(seed, stroke)) as [Part[], Part[], Part[]];
            expect(first.length).toBeGreaterThanOrEqual(8);
            expect([half.length, last.length]).toEqual([first.length, first.length]);
            expect(spreadOf(first).far).toBeLessThan(14);
            expect(spreadOf(half).far).toBeGreaterThan(spreadOf(first).far * 1.5);
            expect(spreadOf(last).size).toBeGreaterThan(spreadOf(half).size);
            expect(spreadOf(last).far).toBeLessThan(120);
        }
    });

    it('is another cloud each time', () => {
        expect(new Set(SEEDS.map((seed) => JSON.stringify(at(seed, 0.5)))).size).toBe(SEEDS.length);
    });
});

describe('a creature that takes other colours', () => {
    const [from, to] = [tintsOf(seeded(1)), tintsOf(seeded(2))];
    it('has its own before, the others after', () => {
        expect(dyed(from, to, 0)).toBe(from);
        expect(dyed(from, to, 1)).toBe(to);
    });

    /** One set of colours, its body's hue, lightness and chroma these. */
    const body = (h: number, l: number, c: number): Paints => {
        const paint = { ...from.body, night: { l, c, h }, day: { l: l / 2, c, h } };
        return { ...from, body: paint };
    };
    it.each([
        { was: 20, will: 100, halfway: 60 },
        { was: 350, will: 30, halfway: 370 },
        { was: 10, will: 330, halfway: -10 }
    ])('goes the shorter way round from a hue of $was to $will, in both themes', ({ was, will, halfway }) => {
        const { night, day } = dyed(body(was, 0.4, 0.1), body(will, 0.8, 0.2), 0.5).body;
        expect(night.h).toBeCloseTo(halfway);
        expect(day.h).toBeCloseTo(halfway);
        expect([night.l, day.l, night.c]).toEqual([0.6, 0.3, 0.15].map((value) => expect.closeTo(value)));
    });

    it('goes in every colour it has', () => {
        const half = dyed(from, to, 0.5);
        for (const tint of Object.keys(to) as (keyof Paints)[])
            expect(half[tint].night.l).toBeCloseTo((from[tint].night.l + to[tint].night.l) / 2);
    });
});
