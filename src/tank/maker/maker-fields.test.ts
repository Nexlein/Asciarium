import { describe, expect, it } from 'vitest';
import { BODIES, EYES, SIZES, TAILS } from '../../../shared/fish.ts';
import { randomParts } from './maker-fields.ts';

/** A random source that gives these draws in turn. */
const draws =
    (...values: number[]) =>
    () =>
        values.shift() ?? 0;

describe('the fish the maker starts from', () => {
    it("takes the first shapes and the theme's ink from the lowest draws", () => {
        expect(randomParts(() => 0)).toEqual({
            tail: '><',
            body: '(',
            eye: '°',
            size: 2,
            colours: { tail: 'ink', body: 'ink', eye: 'ink' }
        });
    });

    it("reaches the last shapes and pink's last hue, across 0, from the highest draws", () => {
        expect(randomParts(() => 0.9999)).toEqual({
            tail: TAILS.at(-1),
            body: BODIES.at(-1),
            eye: EYES.at(-1),
            size: SIZES.at(-1),
            colours: { tail: 9, body: 9, eye: 9 }
        });
    });

    it('draws the shapes, then the size, then a colour for each coloured part: the ink, or a band and a hue in it', () => {
        expect(randomParts(draws(0.2, 0.5, 0.7, 0.4, 0.05, 0.5, 0.5, 0.5, 0.95, 0, 0))).toEqual({
            tail: '}<',
            body: '#',
            eye: '@',
            size: 3,
            colours: { tail: 'ink', body: 195, eye: 10 }
        });
    });
});
