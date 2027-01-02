import { describe, expect, it } from 'vitest';
import { vividChroma } from '../colours/chroma.ts';
import { STEPS, toned } from './tones.ts';
import type { Lch, Step } from './tones.ts';

const ALL = STEPS.map((_, step) => step as Step);
/** The lightness, the chroma and the hue a tone is written with. */
function read(css: string): Lch {
    const [, l, c, h] = /^oklch\((\S+) (\S+) ([^ )]+)/.exec(css)!;
    return { l: Number(l), c: Number(c), h: Number(h) };
}
const tones = (colour: Lch, warm = 1) => ALL.map((step) => read(toned(colour, step, warm)));
const HUES = Array.from({ length: 72 }, (_, at) => at * 5);
/** How far apart two hues are, round the wheel. */
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('the tones of a low poly colour', () => {
    it('go from dark to light, the colour itself the fourth', () => {
        for (const h of HUES)
            for (const l of [0.42, 0.6, 0.76, 0.9]) {
                const all = tones({ l, c: 0.12, h });
                for (const [at, { l: light }] of all.slice(1).entries()) expect(light).toBeGreaterThan(all[at]!.l);
                expect(all[3]!.l).toBeCloseTo(l);
                expect(apart(all[3]!.h, h)).toBeCloseTo(0);
            }
    });

    it('stay in what sRGB shows', () => {
        for (const h of HUES)
            for (const { l, c, h: hue } of tones({ l: 0.75, c: 0.17, h }))
                expect(vividChroma(l, c, hue)).toBeGreaterThanOrEqual(c - 0.002);
    });

    it('turn toward the blue in shade, the short way and never past it, and the other way in the light', () => {
        // Yellow and what is before it through red, green and what is after it through cyan
        for (const [h, deepest, brightest] of [
            [63, 33, 80],
            [100, 70, 117],
            [140, 170, 123],
            [260, 270, 243],
            [280, 270, 297],
            [320, 290, 337],
            [10, 340, 27]
        ] as const) {
            const all = tones({ l: 0.7, c: 0.12, h });
            expect([all[0]!.h, all[5]!.h]).toEqual([deepest, brightest]);
            // As far as the light is warm
            expect(tones({ l: 0.7, c: 0.12, h }, 0)[5]!.h).toBe(h);
        }
    });

    it('keep an orange an orange in its shades: turned to red, not mixed to mud', () => {
        const [deepest] = tones({ l: 0.755, c: 0.17, h: 63 });
        expect(deepest!.h).toBeLessThan(40);
        expect(deepest!.h).toBeGreaterThan(25);
        expect(deepest!.c).toBeGreaterThan(0.12);
    });

    it('give a grey the blue of the water in shade and the yellow of the sun in the light', () => {
        const [deepest, , , itself, , brightest] = tones({ l: 0.9, c: 0.02, h: 269 });
        expect([deepest!.h, brightest!.h]).toEqual([270, 85]);
        expect(deepest!.c).toBeGreaterThan(itself!.c);
        expect(brightest!.c).toBeLessThan(itself!.c);
        expect(brightest!.l).toBeLessThanOrEqual(0.985);
    });

    it('stand apart as deep as told, and keep what lets the light through', () => {
        const colour = { l: 0.8, c: 0.1, h: 200, a: 0.5 };
        const [most, least] = [1.2, 0.5].map((deep) => read(toned(colour, 0, 1, deep)).l);
        expect(most).toBeLessThan(least!);
        for (const step of ALL) expect(toned(colour, step, 1)).toMatch(/ \/ 0\.5\)$/);
    });
});
