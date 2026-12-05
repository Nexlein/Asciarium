// Every language has the same keys as English, each a real text; the lookup finds texts only, never a group or a
// property every object has.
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
    const english = texts(DICTIONARIES.en).map(([key]) => key);

    it.each(LANGS)('%s has every English key and no other', (lang) => {
        expect(texts(DICTIONARIES[lang]).map(([key]) => key)).toEqual(english);
    });

    it.each(LANGS)('%s: every text is a string with words, no stray space', (lang) => {
        for (const [key, text] of texts(DICTIONARIES[lang])) {
            expect(typeof text, key).toBe('string');
            expect(String(text).trim(), key).toBe(text);
            expect(String(text).length, key).toBeGreaterThan(0);
        }
    });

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
