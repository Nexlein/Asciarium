import { describe, expect, it } from 'vitest';
import { lightOf, stepOf, visitLight } from './light.ts';
import type { Light } from './light.ts';
import type { Point } from './solids.ts';

const lights = Array.from({ length: 600 }, (_, seed) => lightOf(seed));
/** A face seen from the front that leans this way: right and down are above 0. */
const leaning = (right: number, down: number): Point[] => [
    [0, 0, 0],
    [10, 0, -10 * right],
    [10, 10, -10 * right - 10 * down],
    [0, 10, -10 * down]
];
const [UP, DOWN, LEFT, RIGHT, FRONT] = [leaning(0, -1), leaning(0, 1), leaning(-1, 0), leaning(1, 0), leaning(0, 0)];

/** How many steps what faces the light stands off what does not. */
const apart = (light: Light, calm?: number) => stepOf(UP, light, calm) - stepOf(DOWN, light, calm);

describe('the light of a visit', () => {
    it('is the same from the same seed, another from another: its side, its clearness, its warmth', () => {
        expect(lightOf(7)).toEqual(lightOf(7));
        for (const of of [({ from }: Light) => from[0], ({ clear }: Light) => clear, ({ warm }: Light) => warm])
            expect(new Set(lights.map(of)).size).toBeGreaterThan(590);
        const fromLeft = lights.filter(({ from }) => from[0] < 0).length;
        expect(fromLeft / lights.length).toBeCloseTo(0.5, 0.9);
    });

    it('falls from above, more or less from one side, a step long', () => {
        for (const { from, clear, warm } of lights) {
            expect(Math.hypot(...from)).toBeCloseTo(1);
            expect(from[1]).toBeLessThan(-0.6);
            expect(from[2]).toBeGreaterThan(0.5);
            expect(clear).toBeGreaterThanOrEqual(0.75);
            expect(clear).toBeLessThanOrEqual(1.15);
            expect(warm).toBeGreaterThanOrEqual(0.6);
            expect(warm).toBeLessThanOrEqual(1);
        }
    });

    it('lights what faces it and shades what does not, whichever way round a face is told', () => {
        for (const light of lights) {
            expect(stepOf(UP, light)).toBeGreaterThanOrEqual(4);
            expect(stepOf(DOWN, light)).toBeLessThanOrEqual(1);
            expect(stepOf(UP.toReversed(), light)).toBe(stepOf(UP, light));
            const [lit, shaded] = light.from[0] < 0 ? [LEFT, RIGHT] : [RIGHT, LEFT];
            expect(stepOf(lit, light)).toBeGreaterThanOrEqual(stepOf(shaded, light));
        }
    });

    it('stands the lights off the shades more as it is clear, less on what is calm', () => {
        const [first] = lights;
        const [soft, clear] = [0.75, 1.15].map((each) => apart({ ...first!, clear: each }));
        expect(clear).toBeGreaterThan(soft!);
        for (const light of lights) expect(apart(light, 0.5)).toBeLessThan(apart(light));
        expect(new Set(lights.map((light) => stepOf(FRONT, light)))).toEqual(new Set([3]));
    });

    it('is one for the whole visit, its side the other for what is shown mirrored', () => {
        const light = visitLight();
        expect(visitLight()).toBe(light);
        expect(light.from[0]).not.toBe(0);
        const [x, y, z] = light.from;
        expect(visitLight(true)).toEqual({ ...light, from: [-x, y, z] });
        expect(stepOf(LEFT, visitLight(true))).toBe(stepOf(RIGHT, light));
    });
});
