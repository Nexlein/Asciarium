// Every text has words; the lookup finds texts only, never a group or a property every object has.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LANG, LANGS } from '../core/lang.ts';
import type { Lang } from '../core/lang.ts';
import { DICTIONARIES, WORDS, lookup } from './dictionaries.ts';
import { PHRASES } from './phrases.ts';

/** Every dotted key to a text, and the text. */
function texts(node: object, prefix = ''): [string, unknown][] {
    return Object.entries(node).flatMap(([key, value]) =>
        value && typeof value === 'object' ? texts(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]]
    );
}

/** Every text in this language: the dictionary's, and what the creatures that pass by say (phrases.ts). */
const written = (lang: Lang) => [
    ...texts(DICTIONARIES[lang]),
    ...texts(PHRASES).filter(([key]) => key.endsWith(`.${lang}`))
];

/** A text's placeholders, "{count}", "{name}", in order of name. */
function placeholders(text: unknown): string[] {
    return (String(text).match(/\{\w+\}/g) ?? []).toSorted();
}

describe('the dictionaries', () => {
    // Same keys, strings only: `fr: Dictionary` (typeof en) makes tsc check that
    it.each(LANGS)('%s: every text has words, no stray space', (lang) => {
        for (const [key, text] of written(lang)) {
            expect(String(text).trim(), key).toBe(text);
            expect(String(text).length, key).toBeGreaterThan(0);
        }
    });

    it('French puts a no-break space before : ? ! and ;, English no space at all', () => {
        for (const [key, text] of written('fr')) expect(String(text), key).not.toMatch(/(?<!\u00a0)[:?!;]/);
        for (const [key, text] of written('en')) expect(String(text), key).not.toMatch(/\s[:?!;]/);
    });

    it('French holds its quotes to the words inside them with a no-break space: "«\u00a0Vos liens\u00a0»"', () => {
        for (const [key, text] of written('fr')) {
            expect(String(text), key).not.toMatch(/«(?!\u00a0)/);
            expect(String(text), key).not.toMatch(/(?<!\u00a0)»/);
        }
    });

    it.each(LANGS.filter((lang) => lang !== DEFAULT_LANG))(
        '%s: holds the keys of English, and their placeholders as many times: "{count}", "{name}"',
        (lang) => {
            const other = new Map(texts(DICTIONARIES[lang]));
            const english = texts(DICTIONARIES[DEFAULT_LANG]);
            expect([...other.keys()].toSorted()).toEqual(english.map(([key]) => key).toSorted());
            for (const [key, text] of english) expect(placeholders(other.get(key)), key).toEqual(placeholders(text));
        }
    );

    // A bare U+00A0 looks like a space: a search for the visible text misses it, and a review cannot see it
    it.each(['en.ts', 'fr.ts', 'phrases.ts'])(
        '%s writes each no-break space as \\u00a0, never the bare character',
        (file) => {
            const source = readFileSync(resolve(import.meta.dirname, file), 'utf8');
            expect(source.split('\n').filter((line) => /[\u00a0\u202f]/.test(line))).toEqual([]);
        }
    );

    it('French holds a number to the word after it with a no-break space: "24\u00a0poissons", "{max}\u00a0caractères"', () => {
        for (const [key, text] of written('fr'))
            expect(String(text), key).not.toMatch(/(\d|\{(count|max|number|hue)\}) \p{L}/u);
    });

    it.each(LANGS)('%s: the hint names the button to feed as it reads, for a mouse and a finger', (lang) => {
        const { hint, tank } = DICTIONARIES[lang];
        expect(hint.feed).toContain(tank.feed);
        expect(hint.feedTouch).toContain(tank.feed);
    });

    it.each(LANGS)('%s: the first of the month is the digit 1, then any ordinal letters: "1", "1er"', (lang) => {
        expect(DICTIONARIES[lang].tank.firstOfMonth).toMatch(/^1\p{L}*$/u);
    });

    it('English writes the first of the month as the bare digit, as en-GB dates do: "1 December", never "1st"', () => {
        expect(DICTIONARIES.en.tank.firstOfMonth).toBe('1');
    });

    // The browser tests read the link's name from here, so only this catches a switch named in the wrong language
    it('the language switch names the other language in that language', () => {
        expect(DICTIONARIES.en.controls.otherLanguage).toBe('Français');
        expect(DICTIONARIES.fr.controls.otherLanguage).toBe('English');
    });
});

describe("the tank's script's words", () => {
    // The pages' and the legal page's words go into the pages at build time: the script never carries them
    it.each(LANGS)('%s: hold no page, missing page or legal words', (lang) => {
        expect(Object.keys(WORDS[lang]).toSorted()).toEqual(['links', 'maker', 'tank']);
    });

    it.each(LANGS)('%s: are the same words as the whole dictionary', (lang) => {
        for (const [group, words] of Object.entries(WORDS[lang]))
            expect(words).toBe(DICTIONARIES[lang][group as keyof typeof WORDS.en]);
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
