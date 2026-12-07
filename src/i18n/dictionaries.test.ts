// Every text has words; the lookup finds texts only, never a group or a property every object has.
import { describe, expect, it } from 'vitest';
import { LANGS } from '../core/lang.ts';
import { DICTIONARIES, lookup } from './dictionaries.ts';

/** Every dotted key to a text, and the text. */
function texts(node: object, prefix = ''): [string, unknown][] {
    return Object.entries(node).flatMap(([key, value]) =>
        value && typeof value === 'object' ? texts(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]]
    );
}

describe('the dictionaries', () => {
    // Same keys, strings only: `fr: Dictionary` (typeof en) makes tsc check that
    it.each(LANGS)('%s: every text has words, no stray space', (lang) => {
        for (const [key, text] of texts(DICTIONARIES[lang])) {
            expect(String(text).trim(), key).toBe(text);
            expect(String(text).length, key).toBeGreaterThan(0);
        }
    });

    it('French puts a no-break space before : ? ! and ;, English no space at all', () => {
        for (const [key, text] of texts(DICTIONARIES.fr)) expect(String(text), key).not.toMatch(/(?<!\u00a0)[:?!;]/);
        for (const [key, text] of texts(DICTIONARIES.en)) expect(String(text), key).not.toMatch(/\s[:?!;]/);
    });

    it('French holds a number to the word after it with a no-break space: "24\u00a0poissons", "3\u00a0j"', () => {
        for (const [key, text] of texts(DICTIONARIES.fr))
            expect(String(text), key).not.toMatch(/(\d|\{count\}) \p{L}/u);
    });

    // The browser tests read the link's name from here, so only this catches a switch named in the wrong language
    it('the language switch names the other language in that language', () => {
        expect(DICTIONARIES.en.controls.otherLanguage).toBe('Français');
        expect(DICTIONARIES.fr.controls.otherLanguage).toBe('English');
    });
});

describe('lookup', () => {
    it('finds a text by its dotted key', () => {
        expect(lookup('en', 'page.intro')).toBe(DICTIONARIES.en.page.intro);
        expect(lookup('fr', 'themes.daylight')).toBe('Plein jour');
    });

    it.each(['page', 'page.nope', 'nope.title', 'constructor', 'page.constructor', 'page.title.length', ''])(
        'finds nothing at %j',
        (key) => {
            expect(lookup('en', key)).toBeUndefined();
        }
    );
});
