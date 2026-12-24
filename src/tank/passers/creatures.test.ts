// The four creatures that pass by, at every moment of their swim, whatever they are drawn in.
import { describe, expect, it } from 'vitest';
import type { Place } from '../low-poly/solids.ts';
import { seeded } from '../world/chance.ts';
import { jellyfish } from './jellyfish.ts';
import { octopus } from './octopus.ts';
import { MIDWAY } from './parts.ts';
import type { Moment, Part, Posture } from './parts.ts';
import { shrimp } from './shrimp.ts';
import { turtle } from './turtle.ts';

const CREATURES = Object.entries({ octopus, shrimp, jellyfish, turtle });
const SEEDS = Array.from({ length: 120 }, (_, seed) => seed + 1);
const AT_REST: Moment = { ...MIDWAY, stroke: 0 };
/** As far as a creature holds itself, each way and together (habits.ts); its tilt turns it whole (whole.test.ts). */
const POSTURES: Partial<Posture>[] = [
    { spread: 1 },
    { spread: -1 },
    { lean: 1 },
    { lean: -1 },
    { spread: 1, lean: 1 },
    { spread: -1, lean: -1, tuck: 0.5 },
    { spread: 1, lean: -1, tuck: 1 }
];

/** The places a part goes through. */
const placesOf = (parts: readonly Part[]): Place[] =>
    parts.flatMap((part): Place[] => {
        if (part.kind === 'hull') return part.outline.map(([x, y]): Place => [x, y]);
        return part.kind === 'limb' ? [...part.line] : [part.at];
    });
/** What a part is, wherever it is. */
const shapeOf = (parts: readonly Part[]) =>
    parts.map((part) => [part.kind, 'tint' in part ? part.tint : part.look, placesOf([part]).length]);
/** The furthest any place moves between two moments. */
function leap(from: readonly Part[], to: readonly Part[]): number {
    const there = placesOf(to);
    return Math.max(...placesOf(from).map(([x, y], at) => Math.hypot(x - there[at]![0], y - there[at]![1])));
}

describe.each(CREATURES)('%s', (_, creature) => {
    it('is drawn the same again from one seed, and otherwise from another', () => {
        const drawn = SEEDS.map((seed) => JSON.stringify(creature(seeded(seed))(AT_REST)));
        expect(JSON.stringify(creature(seeded(1))(AT_REST))).toBe(drawn[0]);
        expect(new Set(drawn).size).toBe(SEEDS.length);
    });

    it('keeps near its middle, about as large as told, at any moment', () => {
        for (const seed of SEEDS) {
            const at = creature(seeded(seed));
            for (const [stroke, sway, tuck] of [
                [0, 0, 0],
                [0.2, 0.6, 0],
                [0.5, 0.3, 0.5],
                [0.8, 0.9, 1]
            ] as const)
                for (const posture of [{ tuck }, ...POSTURES]) {
                    const places = placesOf(at({ ...MIDWAY, stroke, sway, ...posture }));
                    expect(places.every((place) => place.every(Number.isFinite))).toBe(true);
                    expect(Math.max(...places.map(([x]) => Math.abs(x)))).toBeLessThan(98);
                    expect(Math.max(...places.map(([, y]) => Math.abs(y)))).toBeLessThan(98);
                }
        }
    });

    it('has the same parts at any moment, in the same order', () => {
        for (const seed of SEEDS.slice(0, 40)) {
            const at = creature(seeded(seed));
            for (const posture of [{ tuck: 1 }, ...POSTURES])
                expect(shapeOf(at({ ...MIDWAY, stroke: 0.4, sway: 0.7, ...posture }))).toEqual(shapeOf(at(AT_REST)));
        }
    });

    it('moves without a jump, from one stroke into the next too', () => {
        for (const seed of SEEDS.slice(0, 40)) {
            const at = creature(seeded(seed));
            const steps = 60;
            const poses = Array.from({ length: steps + 1 }, (__, step) =>
                at({ ...MIDWAY, stroke: (step % steps) / steps, sway: (step % steps) / steps })
            );
            expect(Math.max(...poses.slice(1).map((pose, step) => leap(poses[step]!, pose)))).toBeLessThan(12);
            // From one posture to another too
            const held = Array.from({ length: steps + 1 }, (__, step) =>
                at({ ...MIDWAY, spread: (2 * step) / steps - 1, lean: 1 - (2 * step) / steps })
            );
            expect(Math.max(...held.slice(1).map((pose, step) => leap(held[step]!, pose)))).toBeLessThan(6);
        }
    });

    it('swims: every stroke changes how it holds itself, and so does each posture', () => {
        for (const seed of SEEDS.slice(0, 40)) {
            const at = creature(seeded(seed));
            expect(leap(at(AT_REST), at({ ...AT_REST, stroke: 0.25 }))).toBeGreaterThan(2);
            expect(leap(at(AT_REST), at({ ...AT_REST, sway: 0.25 }))).toBeGreaterThan(0.5);
            expect(leap(at(AT_REST), at({ ...AT_REST, tuck: 1 }))).toBeGreaterThan(6);
            for (const posture of POSTURES.slice(0, 4))
                expect(leap(at(AT_REST), at({ ...AT_REST, ...posture })), JSON.stringify(posture)).toBeGreaterThan(3);
        }
    });
});

describe('an octopus', () => {
    it('has its eight arms, long or short, as its lines say', () => {
        for (const seed of SEEDS) {
            const tips = octopus(seeded(seed))(AT_REST).filter((part) => part.kind === 'limb' && part.tip);
            expect(tips, `seed ${seed}`).toHaveLength(8);
        }
    });
});
