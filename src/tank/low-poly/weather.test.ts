// The weather at the surface in low poly (src/tank/low-poly/weather.ts).
import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import type { Motif } from './motifs.ts';
import { flake, floe, ripple } from './weather.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const pointsOf = ({ faces }: Motif) => faces.flatMap(({ points }) => points);

describe('the weather in low poly', () => {
    it.each(
        Object.entries({
            ripple: (seed: number) => ripple(seeded(seed), 5 + (seed % 20)),
            flake: (seed: number) => flake(seeded(seed), 2.5 + (seed % 10) * 0.3),
            floe: (seed: number) => floe(seeded(seed), 60 + seed, 11 + (seed % 10))
        })
    )('stays in its own box, so nothing is cut off, and never comes twice alike: %s', (_name, make) => {
        for (const seed of SEEDS) {
            const motif = make(seed);
            for (const [x, y] of pointsOf(motif)) {
                expect(Math.min(x, y)).toBeGreaterThanOrEqual(-1e-9);
                expect(x).toBeLessThanOrEqual(motif.wide + 1e-9);
                expect(y).toBeLessThanOrEqual(motif.high + 1e-9);
            }
        }
        expect(new Set(SEEDS.map((seed) => JSON.stringify(make(seed)))).size).toBe(SEEDS.length);
    });

    it('lay a ring flat on the water, open in its middle', () => {
        for (const seed of SEEDS) {
            const { wide, high, faces } = ripple(seeded(seed), 20);
            expect(wide).toBe(40);
            expect(high).toBeLessThan(wide / 3);
            const middle = [wide / 2, high / 2] as const;
            // As shares of its two radii, no point is in its inner two thirds
            for (const [x, y] of pointsOf({ wide, high, faces }))
                expect(Math.hypot((x - middle[0]) / middle[0], (y - middle[1]) / middle[1])).toBeGreaterThan(0.65);
        }
    });

    it('cut a snowflake as a star of six arms', () => {
        for (const seed of SEEDS) {
            const { faces } = flake(seeded(seed), 4);
            const tips = new Set(
                pointsOf({ wide: 8, high: 8, faces })
                    .filter(([x, y]) => Math.hypot(x - 4, y - 4) > 3.9)
                    .map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`)
            );
            expect(tips.size).toBe(6);
        }
    });

    it('cut a floe in blocks under a strip of snow, its top level, its foot shallow at its sides', () => {
        for (const seed of SEEDS) {
            const ice = floe(seeded(seed), 100, 16);
            expect(new Set(ice.faces.map(({ colour }) => colour))).toEqual(new Set(['own', 'light']));
            const snow = ice.faces.filter(({ colour }) => colour === 'light').flatMap(({ points }) => points);
            expect(Math.min(...snow.map(([, y]) => y))).toBe(0);
            const foot = (from: number, to: number) =>
                Math.max(...pointsOf(ice).flatMap(([x, y]) => (x >= from && x <= to ? [y] : [])));
            expect(foot(0, 6)).toBeLessThan(foot(10, 90));
            expect(foot(94, 100)).toBeLessThan(foot(10, 90));
        }
    });
});
