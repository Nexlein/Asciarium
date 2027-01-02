import { describe, expect, it } from 'vitest';
import { spanAt, spanOf } from '../../../../tests/shapes.ts';
import { lightOf, stepOf } from '../../low-poly/light.ts';
import { seeded } from '../../world/chance.ts';
import { GRID } from '../grid.ts';
import { rock } from '../pieces.ts';
import { cutRock } from './landscape.ts';
import { tintsOf } from '../../low-poly/tints.ts';

const COLUMN = GRID.narrowest;
/** How many rows high a rock may be over the side of its cave, at its lowest. */
const LOWEST = 1.9;
/** How high eyes on a cave's second row reach, in pixels. */
const EYES = 1.7 * GRID.line;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const LIGHTS = [1, 2, 3, 4, 5].map(lightOf);
/** Rocks of every size, with a cave when they are big enough for one: in characters, and the same cut in facets. */
const ROCKS = Array.from({ length: 60 }, (_, i) => {
    const random = seeded(i + 1);
    const drawn = rock(random, (i % 6) / 5, true);
    return { drawn, cut: cutRock(random, drawn, COLUMN) };
});
/** A rock of this size without a cave, cut from this seed. */
const whole = (seed: number, size: number) => {
    const random = seeded(seed);
    return cutRock(random, rock(random, size, false), COLUMN).solid;
};

describe('cutRock', () => {
    it('gives the height of what is drawn at each column, near the height of its characters', () => {
        for (const [at, { drawn, cut }] of ROCKS.entries()) {
            const { profile, solid } = cut;
            expect(profile).toHaveLength(drawn.profile.length);
            expect(solid.wide).toBe(profile.length * COLUMN);
            for (const [col, height] of profile.entries()) {
                const [top, foot] = spanOf(solid.faces, 0, (col + 0.5) * COLUMN)!;
                expect(solid.high - top, `${at}, ${col}`).toBeCloseTo(height * GRID.line, 6);
                // No water through it: it reaches down to its foot
                expect(foot, `${at}, ${col}`).toBeCloseTo(solid.high, 6);
                expect(Math.abs(height - drawn.profile[col]!), `${at}, ${col}`).toBeLessThan(1.5);
            }
        }
    });

    it('stays in its box, its whole foot on the sand', () => {
        for (const { cut } of ROCKS) {
            const { wide, high, faces } = cut.solid;
            for (const [x, y] of faces.flatMap(({ points }) => points)) {
                expect(x).toBeGreaterThanOrEqual(0);
                expect(x).toBeLessThanOrEqual(wide);
                expect(y).toBeGreaterThanOrEqual(-1e-9);
                expect(y).toBeLessThanOrEqual(high + 1e-9);
            }
        }
    });

    it('never cuts two alike, a bigger one at more corners and in more facets', () => {
        expect(new Set(ROCKS.map(({ cut }) => JSON.stringify(cut.solid.faces))).size).toBe(ROCKS.length);
        const [small, big] = [0, 1].map((size) => SEEDS.map((seed) => whole(seed, size)));
        const facets = (rocks: typeof small) => rocks!.reduce((sum, { faces }) => sum + faces.length, 0);
        // The corners of its outline: at no distance toward the viewer, over its foot
        const corners = (rocks: typeof small) =>
            rocks!.reduce((sum, { high, faces }) => {
                const outer = faces.flatMap(({ points }) => points).filter(([, y, z]) => z === 0 && y < high - 1e-6);
                return sum + new Set(outer.map(([x]) => x)).size;
            }, 0);
        expect(facets(big)).toBeGreaterThan(facets(small) * 1.5);
        expect(corners(big)).toBeGreaterThan(corners(small) * 1.5);
    });

    it('leans its facets many ways: in three tones at least whatever the light, most often five or six', () => {
        const { calm } = tintsOf(seeded(1)).rock;
        const tones = SEEDS.flatMap((seed) => {
            const { faces } = whole(seed, (seed % 5) / 4);
            return LIGHTS.map((light) => new Set(faces.map(({ points }) => stepOf(points, light, calm))).size);
        });
        expect(Math.min(...tones)).toBeGreaterThanOrEqual(3);
        expect(tones.reduce((sum, count) => sum + count, 0) / tones.length).toBeGreaterThan(4.5);
    });

    it('opens its cave under its outline, dark all round the eyes that may look out of it', () => {
        const caved = ROCKS.flatMap(({ drawn, cut }) => (drawn.cave ? [{ ...cut, cave: drawn.cave }] : []));
        expect(caved.length).toBeGreaterThan(10);
        for (const { solid, cave } of caved) {
            const dark = solid.faces.filter(({ colour }) => colour === 'cave');
            expect(dark).toHaveLength(1);
            // On its second row, over the middle half of its mouth
            for (const share of [0.25, 0.5, 0.75]) {
                const col = cave.col + share * cave.width;
                const [top, foot] = spanAt(dark[0]!.points, 0, col * COLUMN)!;
                expect(foot).toBeCloseTo(solid.high, 6);
                expect(solid.high - top).toBeGreaterThan(EYES);
            }
        }
        for (const { drawn, cut } of ROCKS)
            if (!drawn.cave) expect(cut.solid.faces.every(({ colour }) => colour === 'rock')).toBe(true);
    });

    it('keeps rock over its cave and room for eyes in it, over the lowest rock that has one', () => {
        for (const seed of SEEDS) {
            const low = { profile: Array.from({ length: 20 }, () => LOWEST), cave: { col: 6, width: 4 } };
            const { solid } = cutRock(seeded(seed), low, COLUMN);
            const dark = solid.faces.filter(({ colour }) => colour === 'cave');
            for (let col = 5; col < 11; col += 0.25) {
                const inside = spanOf(dark, 0, (col + 0.01) * COLUMN);
                const [top] = spanOf(solid.faces, 0, (col + 0.01) * COLUMN)!;
                if (inside) expect(inside[0] - top, `${seed}, ${col}`).toBeGreaterThan(5);
            }
            // Eyes stand on its second row, in its middle two columns
            for (const col of [7.05, 8, 8.95])
                expect(solid.high - spanOf(dark, 0, col * COLUMN)![0], `${seed}, ${col}`).toBeGreaterThan(EYES);
        }
    });
});
