// The colours' bands and the maker's swatches (src/tank/colours/colours.ts). The names in words: words.test.ts.
import { describe, expect, it } from 'vitest';
import { HUE_MAX } from '../../../shared/fish.ts';
import { seeded } from '../world/chance.ts';
import { SWATCHES, colourOf, drawColour } from './colours.ts';

describe("the maker's swatches", () => {
    it('take the middle of each band, in the order of the names, pink across 0', () => {
        // Worked by hand from the bands' starts: (10 + 45) / 2, ..., (335 + 370) / 2 less 360
        expect(SWATCHES).toEqual([28, 63, 100, 145, 195, 253, 310, 353]);
    });

    it('each fall in the band of its own colour', () => {
        expect(SWATCHES.map(colourOf)).toEqual(['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink']);
    });
});

describe('a colour drawn at random', () => {
    const random = seeded(9);
    const drawn = Array.from({ length: 8000 }, () => drawColour(random));
    const hues = drawn.filter((colour) => colour !== 'ink');

    it('is always a whole hue of the circle, or the ink', () => {
        for (const hue of hues) {
            expect(Number.isInteger(hue)).toBe(true);
            expect(hue).toBeGreaterThanOrEqual(0);
            expect(hue).toBeLessThanOrEqual(HUE_MAX);
        }
    });

    it('is the ink about a tenth of the time', () => {
        const share = (drawn.length - hues.length) / drawn.length;
        expect(share).toBeGreaterThan(0.07);
        expect(share).toBeLessThan(0.13);
    });

    it('takes every colour about as often, and any hue of it, not only its swatch', () => {
        const names = hues.map(colourOf);
        for (const name of ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'] as const)
            expect(names.filter((each) => each === name).length).toBeGreaterThan(hues.length / 8 / 1.3);
        expect(new Set(hues).size).toBeGreaterThan(300);
    });
});
