import { describe, expect, it } from 'vitest';
import { BODIES, EYES, SIZES, TAILS } from '../../../shared/fish.ts';
import { randomParts } from './maker-fields.ts';

/** A random source that gives these draws in turn. */
const draws =
    (...values: number[]) =>
    () =>
        values.shift() ?? 0;

describe('the fish the maker starts from', () => {
    it("takes the first shapes and the first swatch's hue, red's, from the lowest draws", () => {
        expect(randomParts(() => 0)).toEqual({
            tail: '><',
            body: '(',
            eye: '°',
            size: 2,
            colours: { tail: 28, body: 28, eye: 28 }
        });
    });

    it("reaches the last shapes and the last swatch's hue, pink's, from the highest draws", () => {
        expect(randomParts(() => 0.9999)).toEqual({
            tail: TAILS.at(-1),
            body: BODIES.at(-1),
            eye: EYES.at(-1),
            size: SIZES.at(-1),
            colours: { tail: 353, body: 353, eye: 353 }
        });
    });

    it("draws the shapes, then the size, then a swatch's hue for each coloured part, never the ink", () => {
        expect(randomParts(draws(0.2, 0.5, 0.7, 0.4, 0.1, 0.5, 0.75))).toEqual({
            tail: '}<',
            body: '#',
            eye: '@',
            size: 3,
            colours: { tail: 28, body: 195, eye: 310 }
        });
    });
});
