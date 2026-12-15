import { describe, expect, it } from 'vitest';
import { drawOne, drawUpTo, seeded, shuffled } from './chance.ts';

describe('the random', () => {
    it('draws a whole number from 0 to the highest, and one of a list: none from an empty one', () => {
        expect([0, 0.5, 0.999_999].map((roll) => drawUpTo(() => roll, 359))).toEqual([0, 180, 359]);
        expect([0, 0.999_999].map((roll) => drawOne(() => roll, ['a', 'b', 'c']))).toEqual(['a', 'c']);
        expect(drawOne(() => 0.5, [])).toBeUndefined();
    });

    it('shuffles a list into an order drawn, keeping every entry, the list itself untouched', () => {
        const list = ['a', 'b', 'c', 'd'];
        // Highest draws keep each entry where it is; lowest ones rotate the list by one
        expect(shuffled(list, () => 0.999_999)).toEqual(['a', 'b', 'c', 'd']);
        expect(shuffled(list, () => 0)).toEqual(['b', 'c', 'd', 'a']);
        expect(shuffled(list, seeded(3)).toSorted()).toEqual(list);
        expect(list).toEqual(['a', 'b', 'c', 'd']);
    });
});
