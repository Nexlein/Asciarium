// The colours' bands and the maker's swatches (src/tank/maker/colours.ts). The names in words: words.test.ts.
import { describe, expect, it } from 'vitest';
import { SWATCHES, colourOf } from './colours.ts';

describe("the maker's swatches", () => {
    it('take the middle of each band, in the order of the names, pink across 0', () => {
        // Worked by hand from the bands' starts: (10 + 45) / 2, ..., (335 + 370) / 2 less 360
        expect(SWATCHES).toEqual([28, 63, 100, 145, 195, 253, 310, 353]);
    });

    it('each fall in the band of its own colour', () => {
        expect(SWATCHES.map(colourOf)).toEqual(['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink']);
    });
});
