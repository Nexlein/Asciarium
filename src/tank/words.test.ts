import { describe, expect, it } from 'vitest';
import { countText, dateText, daysText, describedText } from './words.ts';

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
