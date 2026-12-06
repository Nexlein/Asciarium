import { describe, expect, it } from 'vitest';
import { NEMO } from '../../tests/fixtures.ts';
import { countText, dateText, daysText, describedText, marksText, spokenText } from './words.ts';

describe('the count', () => {
    it('says how many fish swim, in each language', () => {
        expect(countText(24, 'en')).toBe('24 fish');
        expect(countText(1, 'en')).toBe('1 fish');
        expect(countText(24, 'fr')).toBe('24 poissons');
        expect(countText(1, 'fr')).toBe('1 poisson');
    });

    it('says the tank is empty when no fish swims', () => {
        expect(countText(0, 'en')).toBe('No fish yet.');
        expect(countText(0, 'fr')).toBe("Aucun poisson pour l'instant.");
    });
});

describe('the described image', () => {
    const names = ['Nemo', 'Ada', 'Bubbles', 'Dory', 'Zed'];

    it('names one fish, or every fish up to three', () => {
        expect(describedText(['Nemo'], 'en')).toBe('1 fish swims in the tank: Nemo.');
        expect(describedText(names.slice(0, 3), 'en')).toBe('3 fish swim in the tank: Nemo, Ada and Bubbles.');
        expect(describedText(names.slice(0, 2), 'fr')).toBe("2 poissons nagent dans l'aquarium : Nemo et Ada.");
        expect(describedText(['Bulle'], 'fr')).toBe("1 poisson nage dans l'aquarium : Bulle.");
    });

    it('names the first three among more', () => {
        expect(describedText(names, 'en')).toBe('5 fish swim in the tank, among them Nemo, Ada and Bubbles.');
        expect(describedText(names, 'fr')).toBe("5 poissons nagent dans l'aquarium, dont Nemo, Ada et Bubbles.");
    });

    it('says the tank is empty when no fish swims', () => {
        expect(describedText([], 'en')).toBe('No fish yet.');
    });
});

describe("a fish's date", () => {
    // Made at 23:30 on 3 December in the visitor's own time zone, whatever the machine running the tests
    const made = new Date(2026, 11, 3, 23, 30).toISOString();

    it("is the day it was made, in the visitor's time zone, as digits", () => {
        expect(dateText(made)).toBe('2026-12-03');
        expect(dateText(new Date(2026, 0, 9, 0, 5).toISOString())).toBe('2026-01-09');
    });

    it('counts the days in the tank by the calendar: the date shown and the count agree', () => {
        expect(daysText(made, new Date(2026, 11, 3, 23, 50).getTime(), 'en')).toBe('0 d');
        expect(daysText(made, new Date(2026, 11, 4, 0, 10).getTime(), 'en')).toBe('1 d');
        expect(daysText(made, new Date(2026, 11, 13, 12, 0).getTime(), 'fr')).toBe('10 j');
    });

    it("never counts below 0 when the visitor's clock runs behind", () => {
        expect(daysText(made, new Date(2026, 11, 1).getTime(), 'en')).toBe('0 d');
    });
});

describe("a fish's marks", () => {
    it("are the visitor's own fish and the newest, in that order, in each language", () => {
        expect(marksText({ own: true, newest: true }, 'en')).toEqual(['Your fish', 'Newest']);
        expect(marksText({ own: false, newest: true }, 'fr')).toEqual(['Dernier arrivé']);
        expect(marksText({ own: false, newest: false }, 'en')).toEqual([]);
    });
});

/** Noon on this day of December 2026, in the visitor's time zone. */
const day = (date: number) => new Date(2026, 11, date, 12, 0).getTime();

describe('a fish read aloud from the list', () => {
    // Made at 23:30 on 3 December in the visitor's own time zone, as the date shown
    const fish = {
        ...NEMO,
        id: '00000000-0000-4000-8000-000000000012',
        number: 12,
        name: 'Nemo',
        createdAt: new Date(2026, 11, 3, 23, 30).toISOString()
    };
    const member = { fish, depth: 1 as const, own: true, newest: false };

    it('gives its name, number, date in words, days in the tank and marks', () => {
        expect(spokenText(member, day(6), 'en')).toBe(
            'Nemo, number 12, 3 December 2026, 3 days in the tank, Your fish'
        );
        expect(spokenText(member, day(6), 'fr')).toBe(
            "Nemo, numéro 12, 3 décembre 2026, 3 jours dans l'aquarium, Votre poisson"
        );
    });

    it('says "day" for one, and in French for none too', () => {
        expect(spokenText(member, day(4), 'en')).toContain(', 1 day in the tank,');
        expect(spokenText(member, day(3), 'en')).toContain(', 0 days in the tank,');
        expect(spokenText(member, day(4), 'fr')).toContain(", 1 jour dans l'aquarium,");
        expect(spokenText(member, day(3), 'fr')).toContain(", 0 jour dans l'aquarium,");
    });

    it('says the first of the month as French says it: "1er"', () => {
        const first = { ...member, fish: { ...fish, createdAt: new Date(2026, 11, 1, 9, 0).toISOString() } };
        expect(spokenText(first, day(6), 'fr')).toContain(', 1er décembre 2026,');
        expect(spokenText(first, day(6), 'en')).toContain(', 1 December 2026,');
    });

    it('ends with its days when it has no mark, and gives both marks when it has both', () => {
        expect(spokenText({ ...member, own: false }, day(6), 'en')).toBe(
            'Nemo, number 12, 3 December 2026, 3 days in the tank'
        );
        expect(spokenText({ ...member, newest: true }, day(6), 'en')).toMatch(/, Your fish, Newest$/);
    });
});
