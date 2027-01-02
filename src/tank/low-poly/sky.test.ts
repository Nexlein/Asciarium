// The arrival's sky in low poly (src/tank/low-poly/sky.ts).
import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { RAINBOW, drawBird, drawCloud, drawSun, moonShape } from '../world/sky/sky-shapes.ts';
import type { Motif } from './motifs.ts';
import { bird, cloud, drop, meteor, moon, rainbow, sun } from './sky.ts';
import { areaOf } from './solids.ts';

const SEEDS = Array.from({ length: 80 }, (_, at) => at + 1);
const pointsOf = ({ faces }: Motif) => faces.flatMap(({ points }) => points);
const areaIn = ({ faces }: Motif) => faces.reduce((sum, { points }) => sum + areaOf(points), 0);

describe('the sky in low poly', () => {
    it.each(
        Object.entries({
            cloud: (seed: number) => cloud(seeded(seed), drawCloud(seeded(seed), 1 + (seed % 6), 1)),
            bird: (seed: number) => bird(drawBird(seeded(seed), 1)),
            drop: (seed: number) => drop(seeded(seed), 1),
            meteor: (seed: number) => meteor(seeded(seed), 1),
            sun: (seed: number) => sun(seeded(seed), drawSun(seeded(seed)), 34),
            moon: (seed: number) => moon(seeded(seed), 0.05 + (seed / SEEDS.length) * 0.9, seed % 2 === 0, 20)
        })
    )('stays in its own box, so nothing is cut off, and never comes twice alike: %s', (_name, make) => {
        for (const seed of SEEDS) {
            const motif = make(seed);
            expect(motif.faces.length).toBeGreaterThan(1);
            for (const [x, y] of pointsOf(motif)) {
                expect(Math.min(x, y)).toBeGreaterThanOrEqual(-0.5);
                expect(x).toBeLessThanOrEqual(motif.wide + 0.5);
                expect(y).toBeLessThanOrEqual(motif.high + 0.5);
            }
        }
        expect(new Set(SEEDS.map((seed) => JSON.stringify(make(seed)))).size).toBe(SEEDS.length);
    });

    it('lights as much of the moon as its age does, on the side it does', () => {
        for (const seed of SEEDS)
            for (const age of [0.12, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9])
                for (const southern of [false, true]) {
                    const lit = moon(seeded(seed), age, southern, 20);
                    const share = areaIn(lit) / (Math.PI * 20 ** 2);
                    // Cut in flats: a little off the round it is
                    const whole = (1 - Math.cos(2 * Math.PI * age)) / 2;
                    expect(Math.abs(share - whole)).toBeLessThan(0.1);
                    const isIn = moonShape(age, southern);
                    // The tips of a crescent aside, too fine for its flats
                    for (const { points } of lit.faces.filter((face) => areaOf(face.points) > 5)) {
                        const [x, y] = [0, 1].map(
                            (axis) => points.reduce((sum, point) => sum + point[axis as 0 | 1], 0) / points.length
                        ) as [number, number];
                        const near = [-0.12, 0, 0.12].some((off) => isIn(x / 20 - 1 + off, y / 20 - 1));
                        expect(near).toBe(true);
                    }
                }
    });

    it('leaves a new moon dark', () => {
        for (const age of [0, 0.01, 0.99]) expect(moon(seeded(1), age, false, 20).faces).toEqual([]);
    });

    it('arches a rainbow in flats, each colour side by side from one foot to the other', () => {
        for (const seed of SEEDS) {
            const flats = rainbow(seeded(seed), 100, 5);
            const count = flats.length / RAINBOW.length;
            expect(Number.isInteger(count)).toBe(true);
            expect(count).toBeGreaterThanOrEqual(9);
            for (const [at, { d, colour, light }] of flats.entries()) {
                expect(colour).toBe(RAINBOW[at % RAINBOW.length]);
                expect(light).toBeGreaterThan(0.5);
                const far = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) =>
                    Math.hypot(Number(x) - 100, Number(y) - 100)
                );
                const inside = 100 - 5 * (RAINBOW.length - (at % RAINBOW.length));
                expect(Math.abs(Math.min(...far) - inside)).toBeLessThan(0.2);
                expect(Math.abs(Math.max(...far) - inside - 5)).toBeLessThan(0.2);
            }
        }
    });
});
