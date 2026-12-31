import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { bubble, crumb, flake, pop, shred, star } from './motifs.ts';
import type { Motif } from './motifs.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const pointsOf = ({ faces }: Motif) => faces.flatMap(({ points }) => points);
const tintsOf = ({ faces }: Motif) => new Set(faces.map(({ colour }) => colour));

/** How many arms a star has: its points as far out as its box. */
const armsOf = ({ wide, faces }: Motif) =>
    new Set(
        pointsOf({ wide, high: wide, faces })
            .filter(([x, y]) => Math.hypot(x - wide / 2, y - wide / 2) > 0.99 * (wide / 2))
            .map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`)
    ).size;

/** The way each of a bubble's faces starts at, from its middle. */
const angles = (radius: number) =>
    bubble(seeded(5), radius)
        .faces.filter(({ colour }) => colour === 'own')
        .map(({ points }) => Math.atan2(points[0]![1] - radius, points[0]![0] - radius).toFixed(6));

describe('the low poly motifs', () => {
    it('stay in their own box, so nothing is cut off, and never come twice alike', () => {
        const draw = {
            bubble: (seed: number) => bubble(seeded(seed), 1.3 + (seed % 10) * 0.62),
            pop: (seed: number) => pop(seeded(seed)),
            crumb: (seed: number) => crumb(seeded(seed)),
            shred: (seed: number) => shred(seeded(seed)),
            star: (seed: number) => star(seeded(seed), 1 + (seed % 10) * 0.7),
            flake: (seed: number) => flake(seeded(seed), 2.5 + (seed % 10) * 0.3)
        };
        for (const [name, make] of Object.entries(draw)) {
            for (const seed of SEEDS) {
                const motif = make(seed);
                for (const [x, y] of pointsOf(motif)) {
                    expect(Math.min(x, y), `${name} ${seed}`).toBeGreaterThanOrEqual(-1e-9);
                    expect(x, `${name} ${seed}`).toBeLessThanOrEqual(motif.wide + 1e-9);
                    expect(y, `${name} ${seed}`).toBeLessThanOrEqual(motif.high + 1e-9);
                }
            }
            expect(new Set(SEEDS.map((seed) => JSON.stringify(make(seed)))).size, name).toBe(SEEDS.length);
        }
    });

    it('draw a bubble as round as told: a cut stone while small, then a rim, thin inside, a glint at its top left', () => {
        for (const seed of SEEDS) {
            expect(tintsOf(bubble(seeded(seed), 1.3))).toEqual(new Set(['own']));
            const large = bubble(seeded(seed), 6);
            expect(large.wide).toBe(12);
            expect(tintsOf(large)).toEqual(new Set(['own', 'glow', 'light']));
            const glint = large.faces.find(({ colour }) => colour === 'light')!;
            for (const [x, y] of glint.points) expect(Math.max(x, y)).toBeLessThan(6);
            // Its rim close to round
            const far = pointsOf(large).map(([x, y]) => Math.hypot(x - 6, y - 6));
            expect(Math.max(...far)).toBeGreaterThan(5.4);
        }
    });

    it('keep a bubble’s own cut as it grows', () => {
        expect(new Set(angles(6))).toEqual(new Set(angles(3)));
    });

    it('pop in shards that fly off, five to seven, the middle left clear', () => {
        const counts = SEEDS.map((seed) => {
            const popped = pop(seeded(seed));
            const middle = popped.wide / 2;
            for (const [x, y] of pointsOf(popped))
                expect(Math.hypot(x - middle, y - middle)).toBeGreaterThanOrEqual(1.8 - 1e-9);
            return popped.faces.length / 2;
        });
        expect(new Set(counts)).toEqual(new Set([5, 6, 7]));
    });

    it('cut a crumb of food in a few faces, no more than six pixels across', () => {
        for (const seed of SEEDS) {
            const { wide, faces } = crumb(seeded(seed));
            expect(wide).toBeLessThan(6);
            expect(faces.length).toBeGreaterThanOrEqual(3);
            expect(faces.length).toBeLessThanOrEqual(5);
        }
    });

    it('fold a shred of weed along its length, longer than it is wide', () => {
        for (const seed of SEEDS) {
            const { wide, high, faces } = shred(seeded(seed));
            expect(wide).toBeGreaterThan(high * 1.4);
            expect(faces).toHaveLength(4);
        }
    });

    it('cut a star with four to eight arms, as far out as told, and a snowflake with six', () => {
        expect(new Set(SEEDS.map((seed) => armsOf(star(seeded(seed), 5))))).toEqual(new Set([4, 5, 6, 7, 8]));
        for (const seed of SEEDS) expect(armsOf(flake(seeded(seed), 4))).toBe(6);
    });
});
