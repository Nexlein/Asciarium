// The ink an octopus leaves (src/tank/passers/ink.ts) and the colours it takes (dye.ts).
import { describe, expect, it } from 'vitest';
import { tintsOf } from '../seabed/low-poly/tints.ts';
import { seeded } from '../world/chance.ts';
import { dyed } from './dye.ts';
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
/** How far apart two hues are, in degrees. */
const apart = (one: number, other: number) => Math.abs(((((other - one) % 360) + 540) % 360) - 180);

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

    it('goes from one to the other in both themes, its hue the shorter way round', () => {
        for (const seed of SEEDS) {
            const [one, other] = [tintsOf(seeded(seed)), tintsOf(seeded(seed + 1000))];
            const half = dyed(one, other, 0.5);
            expect(Object.keys(half).toSorted()).toEqual(Object.keys(other).toSorted());
            for (const tint of Object.keys(other) as (keyof typeof other)[])
                for (const theme of ['night', 'day'] as const) {
                    const [a, b, c] = [one[tint][theme], half[tint][theme], other[tint][theme]];
                    expect(b.l).toBeCloseTo((a.l + c.l) / 2);
                    expect(b.c).toBeCloseTo((a.c + c.c) / 2);
                    expect(apart(a.h, b.h)).toBeLessThanOrEqual(90.01);
                    expect(apart(a.h, b.h)).toBeCloseTo(apart(b.h, c.h));
                }
        }
    });
});
