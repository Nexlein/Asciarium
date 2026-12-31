import { describe, expect, it } from 'vitest';
import type { Relief } from '../../pixel-art/relief.ts';
import { seeded } from '../../world/chance.ts';
import { sizeOf } from '../looks.ts';
import { seaFan as seaFanShape } from '../plants.ts';
import { coral, seaFan, seaFlowers } from './garden.ts';
import { foldedStrokes } from './growth.ts';
import { grass, kelp } from './landscape.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
/** What grows, by its name, from one seed; the smallest and the largest it may be, wide and high, in CSS pixels. */
const GROWN = {
    kelp: {
        draw: (seed: number) => kelp(seeded(seed), 72 + 12 * (seed % 6), seed % 2 === 0),
        wide: [12, 44],
        high: [72, 150]
    },
    grass: { draw: (seed: number) => grass(seeded(seed), (seed % 6) / 5), wide: [16, 66], high: [10, 42] },
    coral: { draw: (seed: number) => coral(seeded(seed), (seed % 6) / 5), wide: [16, 82], high: [24, 84] },
    fan: { draw: (seed: number) => seaFan(seeded(seed), (seed % 6) / 5), wide: [22, 92], high: [28, 72] },
    flowers: { draw: (seed: number) => seaFlowers(seeded(seed), (seed % 6) / 5), wide: [8, 68], high: [18, 56] }
} as const;

/** The pieces a drawing falls in, two pixels that touch by a corner in one: how many pixels each has. */
function piecesOf({ wide, grains }: Relief): number[] {
    const left = new Set(grains.flatMap((grain, at) => (grain ? [at] : [])));
    const pieces: number[] = [];
    for (const first of left) {
        const piece = [first];
        left.delete(first);
        for (const at of piece)
            for (const down of [-1, 0, 1])
                for (const aside of [-1, 0, 1]) {
                    const next = at + down * wide + aside;
                    if (Math.abs((next % wide) - (at % wide)) <= 1 && left.delete(next)) piece.push(next);
                }
        pieces.push(piece.length);
    }
    return pieces;
}

/** The pixels on the sand, by their columns. */
const footOf = ({ wide, high, grains }: Relief) =>
    grains.slice((high - 1) * wide).flatMap((grain, x) => (grain ? [x] : []));

describe.each(Object.entries(GROWN))('%s in pixels', (name, { draw, wide, high }) => {
    const drawn = SEEDS.map(draw);

    it('keeps within its room, its foot on the sand, its box no larger than it', () => {
        const sizes = drawn.map(sizeOf);
        const all = (side: 'wide' | 'high') => sizes.map((size) => size[side]);
        for (const [side, [least, most]] of [
            ['wide', wide],
            ['high', high]
        ] as const) {
            expect(Math.min(...all(side)), side).toBeGreaterThanOrEqual(least);
            expect(Math.max(...all(side)), side).toBeLessThanOrEqual(most);
        }
        for (const { reliefs } of drawn) {
            const [{ wide: across, grains }] = reliefs;
            expect(footOf(reliefs[0]).length).toBeGreaterThan(0);
            const poses = reliefs.map((relief) => relief.grains);
            expect(poses.some((each) => each.slice(0, across).some(Boolean))).toBe(true);
            if (name !== 'kelp')
                for (const side of [0, across - 1])
                    expect(poses.some((each) => each.some((grain, at) => grain && at % across === side))).toBe(true);
            expect(grains.length % across).toBe(0);
        }
    });

    it('never grows two alike', () => {
        expect(new Set(drawn.map(({ reliefs }) => JSON.stringify(reliefs[0]))).size).toBe(drawn.length);
    });

    it('holds together: no pixel floats by itself', () => {
        for (const [at, { reliefs }] of drawn.entries())
            for (const relief of reliefs) expect(Math.min(...piecesOf(relief)), `${at + 1}`).toBeGreaterThan(4);
    });
});

describe('foldedStrokes', () => {
    it('folds a limb along its middle, one half turned up, the other down', () => {
        const line = [
            [0, 0],
            [10, -2]
        ] as const;
        const [lower, upper] = foldedStrokes('leaf', { line, widths: [2, 2] }, 0.5);
        expect(upper!.lean![1]).toBeLessThan(0);
        expect(lower!.lean![1]).toBeGreaterThan(0);
    });
});

describe('kelp in pixels', () => {
    it('stands with its foot in the middle of its box, on as many columns either side', () => {
        for (const seed of SEEDS) {
            const [relief] = GROWN.kelp.draw(seed).reliefs;
            expect(relief.wide % 2).toBe(1);
            expect(footOf(relief), `${seed}`).toContain((relief.wide - 1) / 2);
        }
    });

    it('comes in the colour of what stands near, or farther back', () => {
        for (const [isFar, tint] of [
            [false, 'leaf'],
            [true, 'farLeaf']
        ] as const) {
            const [{ grains }] = kelp(seeded(1), 100, isFar).reliefs;
            expect(new Set(grains.flatMap((grain) => (grain ? [grain.tint] : [])))).toEqual(new Set([tint]));
        }
    });
});

/** How many pixels a flower's petals have. */
const petals = ({ grains }: Relief) =>
    grains.filter((grain) => grain?.tint === 'body' || grain?.tint === 'petal').length;

describe('sea flowers in pixels', () => {
    it('open and shut on the same stalks, a bud narrower than its flower', () => {
        for (const seed of SEEDS) {
            const [open, shut] = GROWN.flowers.draw(seed).reliefs;
            expect([shut!.wide, shut!.high]).toEqual([open.wide, open.high]);
            expect(footOf(shut!)).toEqual(footOf(open));
            expect(petals(shut!), `${seed}`).toBeLessThan(petals(open));
            expect(petals(shut!), `${seed}`).toBeGreaterThan(0);
            // A heart among the petals, a tip on the bud
            for (const { grains } of [open, shut!]) expect(grains.some((grain) => grain?.tint === 'tip')).toBe(true);
        }
    });
});

describe('a sea fan in pixels', () => {
    it('holds its bars between its ribs, on their way out as they fork, on a foot as thick as drawn', () => {
        const feet = new Set<number>();
        for (const seed of SEEDS) {
            const [{ wide, high, grains }] = GROWN.fan.draw(seed).reliefs;
            // Further up, a rib may end lower than the bar that starts from it
            for (let y = high >> 1; y < high; y++) {
                const row = grains.slice(y * wide, (y + 1) * wide).map((grain) => grain?.tint);
                const bars = row.flatMap((tint, x) => (tint === 'under' ? [x] : []));
                expect(Math.min(...bars, Infinity), `${seed}`).toBeGreaterThanOrEqual(row.indexOf('body'));
                expect(Math.max(...bars, -Infinity), `${seed}`).toBeLessThanOrEqual(row.lastIndexOf('body'));
            }
            feet.add(footOf(GROWN.fan.draw(seed).reliefs[0]).length);
        }
        expect(feet.size).toBeGreaterThan(1);
    });
});

/** The mean of these numbers. */
const mean = (all: number[]) => all.reduce((sum, x) => sum + x, 0) / all.length;

describe('a sea fan', () => {
    it('leans in pixels as its shape does, one way or the other', () => {
        const fans = SEEDS.map((seed) => {
            const [relief] = GROWN.fan.draw(seed).reliefs;
            // How far the middle of its box is to the right of its foot
            const off = (relief.wide - 1) / 2 - mean(footOf(relief));
            return { lean: seaFanShape(seeded(seed), (seed % 6) / 5).lean, off };
        });
        const [left, right] = [-1, 1].map((way) =>
            mean(fans.filter(({ lean }) => lean * way > 0.05).map(({ off }) => off))
        );
        expect(left).toBeLessThan(-1);
        expect(right).toBeGreaterThan(1);
    });
});

describe('a coral and a sea fan in pixels', () => {
    it('show their own colour, a coral its tips and a fan the bars across its ribs', () => {
        for (const [draw, other] of [
            [GROWN.coral.draw, 'tip'],
            [GROWN.fan.draw, 'under']
        ] as const)
            for (const seed of SEEDS) {
                const tints = draw(seed).reliefs[0].grains.flatMap((grain) => (grain ? [grain.tint] : []));
                expect(new Set(tints), `${seed}`).toEqual(new Set(['body', other]));
            }
    });
});
