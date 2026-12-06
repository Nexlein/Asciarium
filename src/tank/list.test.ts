import { describe, expect, it } from 'vitest';
import { NEMO } from '../../tests/fixtures.ts';
import type { Member } from './cast.ts';
import { listOrder, typedRow } from './list.ts';

/** A cast member: fish number `number`, named "Fish n". */
const member = (number: number, own = false): Member => ({
    fish: {
        ...NEMO,
        id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
        number,
        name: `Fish ${number}`,
        createdAt: '2026-12-06T09:30:00.000Z'
    },
    depth: 1,
    own,
    newest: false,
    hidden: false,
    reported: false
});

describe("the list's order", () => {
    it("puts the visitor's fish first, then the newest first", () => {
        const cast = [member(3), member(40), member(7, true), member(12)];
        expect(listOrder(cast).map(({ fish }) => fish.number)).toEqual([7, 40, 12, 3]);
    });

    it('leaves the cast as it was', () => {
        const cast = [member(3), member(40)];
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
