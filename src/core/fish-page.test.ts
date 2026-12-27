import { describe, expect, it } from 'vitest';
import { fishOnPage, fishPage, fishPicture } from './fish-page.ts';
import { LANGS } from './lang.ts';

describe("a fish's page", () => {
    it("is in its language's folder, and gives its number back", () => {
        expect(LANGS.map((lang) => fishPage(42, lang))).toEqual(['/fish/42', '/fr/fish/42']);
        for (const lang of LANGS)
            for (const number of [0, 7, 9_999_999_999]) expect(fishOnPage(fishPage(number, lang))).toBe(number);
    });

    it('has its picture beside it, which is no page', () => {
        expect(LANGS.map((lang) => fishPicture(42, lang))).toEqual(['/fish/42.png', '/fr/fish/42.png']);
        expect(fishOnPage('/fish/42.png')).toBeUndefined();
    });

    it.each([
        '/',
        '/fr/',
        '/fish',
        '/fish/',
        '/fish/042',
        '/fish/-1',
        '/fish/4.2',
        '/fish/Nemo',
        '/fish/42/',
        '/fish/12345678901',
        '/fr/fish',
        '/de/fish/42',
        '/api/fish/42',
        '//fish/42'
    ])('is not at %s', (path) => {
        expect(fishOnPage(path)).toBeUndefined();
    });
});
