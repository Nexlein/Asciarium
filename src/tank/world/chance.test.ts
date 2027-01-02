import { describe, expect, it } from 'vitest';
import { drawCount, drawNear, drawOne, drawSome, drawUpTo, mapAll, seeded, shuffled, within } from './chance.ts';

describe('the random', () => {
    it('draws a whole number from 0 to the highest, and one of a list: none from an empty one', () => {
        expect([0, 0.5, 0.999_999].map((roll) => drawUpTo(() => roll, 359))).toEqual([0, 180, 359]);
        expect([0, 0.999_999].map((roll) => drawOne(() => roll, ['a', 'b', 'c']))).toEqual(['a', 'c']);
        expect(drawOne(() => 0.5, [])).toBeUndefined();
    });

    it('maps a list that is not empty entry by entry, in its order, with each index', () => {
        const mapped = mapAll(['a', 'b'] as const, (entry, at) => `${entry}${at}`);
        expect(mapped).toEqual(['a0', 'b1']);
        // Not empty either, so a draw from it gives a string, never undefined
        expect(drawOne(() => 0, mapped).toUpperCase()).toBe('A0');
    });

    it('shuffles a list into an order drawn, keeping every entry, the list itself untouched', () => {
        const list = ['a', 'b', 'c', 'd'];
        // Highest draws keep each entry where it is; lowest ones rotate the list by one
        expect(shuffled(list, () => 0.999_999)).toEqual(['a', 'b', 'c', 'd']);
        expect(shuffled(list, () => 0)).toEqual(['b', 'c', 'd', 'a']);
        expect(shuffled(list, seeded(3)).toSorted()).toEqual(list);
        expect(list).toEqual(['a', 'b', 'c', 'd']);
    });

    it('draws a number within a range, its ends included', () => {
        expect([0, 0.5, 0.999_999].map((roll) => within(() => roll, [2, 4]))).toEqual([2, 3, expect.closeTo(4, 4)]);
        const random = seeded(7);
        for (let i = 0; i < 2000; i++) {
            const drawn = within(random, [-1.5, 2.5]);
            expect(drawn).toBeGreaterThanOrEqual(-1.5);
            expect(drawn).toBeLessThanOrEqual(2.5);
        }
    });

    it('draws a whole count within a range, each as likely, the ends too, its ends rounded', () => {
        const random = seeded(11);
        const tally = new Map<number, number>();
        for (let i = 0; i < 9000; i++) {
            const drawn = drawCount(random, [2, 4]);
            tally.set(drawn, (tally.get(drawn) ?? 0) + 1);
        }
        expect([...tally.keys()].toSorted((a, b) => a - b)).toEqual([2, 3, 4]);
        // Each a third, give or take: a rounded draw would give 3 half the draws
        for (const times of tally.values()) expect(times).toBeGreaterThan(2700);
        expect([0, 0.999_999].map((roll) => drawCount(() => roll, [0.6, 2.4]))).toEqual([1, 2]);
        expect(drawCount(() => 0.5, [5, 5])).toBe(5);
        // Halves round away from 0 on either side of it, and a range upside down gives its least
        expect([0, 0.999_999].map((roll) => drawCount(() => roll, [-1.5, 1.5]))).toEqual([-2, 2]);
        expect([0, 0.999_999].map((roll) => drawCount(() => roll, [3, 1]))).toEqual([3, 3]);
    });

    it('draws some entries of a list, as many as drawn, in its order, each as likely', () => {
        const list = ['a', 'b', 'c', 'd', 'e'];
        const random = seeded(13);
        const tally = new Map<string, number>();
        const counts = new Set<number>();
        for (let i = 0; i < 5000; i++) {
            const drawn = drawSome(random, list, [1, 3]);
            expect(drawn).toEqual(list.filter((entry) => drawn.includes(entry)));
            counts.add(drawn.length);
            for (const entry of drawn) tally.set(entry, (tally.get(entry) ?? 0) + 1);
        }
        expect([...counts].toSorted((a, b) => a - b)).toEqual([1, 2, 3]);
        // Two of five on average, give or take
        for (const entry of list) expect(Math.abs(tally.get(entry)! / 5000 - 0.4), entry).toBeLessThan(0.03);
        // No more than there are
        expect(drawSome(random, ['a', 'b'], [3, 5])).toEqual(['a', 'b']);
    });

    it('draws a whole number near a draw within a range that is not whole, an end as often as it is reached', () => {
        const random = seeded(12);
        const tally = new Map<number, number>();
        for (let i = 0; i < 16_000; i++) {
            const drawn = drawNear(random, [0.3, 1.9]);
            tally.set(drawn, (tally.get(drawn) ?? 0) + 1);
        }
        // 0 from 0.3 to 0.5, 1 to 1.5, 2 to 1.9: an eighth, five eighths and a quarter
        expect((tally.get(0) ?? 0) / 16_000).toBeCloseTo(0.125, 1);
        expect((tally.get(1) ?? 0) / 16_000).toBeCloseTo(0.625, 1);
        expect((tally.get(2) ?? 0) / 16_000).toBeCloseTo(0.25, 1);
    });
});
