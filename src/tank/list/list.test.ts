import { describe, expect, it } from 'vitest';
import { member, numbered } from '../../../tests/fixtures.ts';
import { listOrder, typedRow } from './list.ts';

describe("the list's order", () => {
    it("puts the visitor's fish first, then the newest first", () => {
        const cast = [
            member(numbered(3)),
            member(numbered(40)),
            member(numbered(7), { own: true }),
            member(numbered(12))
        ];
        expect(listOrder(cast).map(({ fish }) => fish.number)).toEqual([7, 40, 12, 3]);
    });

    it('leaves the cast as it was', () => {
        const cast = [member(numbered(3)), member(numbered(40))];
        listOrder(cast);
        expect(cast.map(({ fish }) => fish.number)).toEqual([3, 40]);
    });
});

describe('a row found by the letters typed', () => {
    const names = ['Nemo', 'Ada', 'Émile', 'Nala', 'ada lovelace'];

    it('is the next row whose name starts with them, from the one given and round again', () => {
        expect(typedRow(names, 1, 'n', 'en')).toBe(3);
        expect(typedRow(names, 4, 'n', 'en')).toBe(0);
        expect(typedRow(names, 0, 'ada l', 'en')).toBe(4);
    });

    it('takes the row it starts from when the name there fits', () => {
        expect(typedRow(names, 3, 'na', 'en')).toBe(3);
    });

    it('sets accents and case aside', () => {
        expect(typedRow(names, 0, 'em', 'fr')).toBe(2);
        expect(typedRow(names, 0, 'ADA', 'en')).toBe(1);
    });

    it('finds none when no name fits', () => {
        expect(typedRow(names, 0, 'z', 'en')).toBe(-1);
        expect(typedRow([], 0, 'a', 'en')).toBe(-1);
    });
});
