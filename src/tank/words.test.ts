import { describe, expect, it } from 'vitest';
import { countText, describedText } from './words.ts';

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
