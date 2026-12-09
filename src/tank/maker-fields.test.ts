import { describe, expect, it } from 'vitest';
import { BODIES, EYES, HUE_MAX, SIZES, TAILS } from '../../shared/fish.ts';
import { HUE_TRACK, randomParts } from './maker-fields.ts';

/** A random source that gives these draws in turn. */
const draws =
    (...values: number[]) =>
    () =>
        values.shift() ?? 0;

describe('the fish the maker starts from', () => {
    it('takes the first shapes and hue 0 from the lowest draws', () => {
        expect(randomParts(() => 0)).toEqual({
            tail: '><',
            body: '(',
            eye: '°',
            size: 2,
            colours: { tail: 0, body: 0, eye: 0 }
        });
    });

    it('reaches the last shapes and HUE_MAX from the highest draws', () => {
        expect(randomParts(() => 0.9999)).toEqual({
            tail: TAILS.at(-1),
            body: BODIES.at(-1),
            eye: EYES.at(-1),
            size: SIZES.at(-1),
            colours: { tail: HUE_MAX, body: HUE_MAX, eye: HUE_MAX }
        });
    });

    it('draws the shapes, then the size, then a hue for each coloured part, never the ink', () => {
        expect(randomParts(draws(0.2, 0.5, 0.7, 0.4, 0.1, 0.5, 0.75))).toEqual({
            tail: '}<',
            body: '#',
            eye: '@',
            size: 3,
            colours: { tail: 36, body: 180, eye: 270 }
        });
    });
});

describe('the hue slider', () => {
    it("paints its track round the whole circle past HUE_MAX, a stop every 30 degrees, at the theme's lightness", () => {
        const stops = [...HUE_TRACK.matchAll(/oklch\(var\(--fish-l\) var\(--fish-c\) (\d+)deg\)/g)].map(([, hue]) =>
            Number(hue)
        );
        expect(stops).toEqual(Array.from({ length: 13 }, (_, stop) => stop * 30));
        expect(stops.at(-1)).toBe(HUE_MAX + 1);
        expect(HUE_TRACK).toMatch(/^linear-gradient\(to right, oklch/);
    });
});
