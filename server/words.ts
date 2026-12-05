// The word check of a name ([ADR 0004](../docs/adr/0004-moderation.md)), on the server only: it runs after `checkName`
// (shared/name.ts) has accepted the name, so every letter already folds to ASCII and no look-alike can hide a word.
//
// A name and each listed word are folded the same way: lower case, accents off, the letters of `foldName` spelled out.
// Leetspeak digits stand for their letters (5h1t), and a letter may repeat (fuuuck). Words of 5 letters or more, and the
// strongest short ones, are refused anywhere, with or without separators (f-u-c-k, fishfucker); other short words only
// as a whole word (Ass, but not Assia or Classic). The allowed words are set aside first.
import { foldName } from '../shared/name.ts';
import { ALLOWED, ANYWHERE_EVEN_SHORT, OWNER_WORDS, RESERVED_ANYWHERE, RESERVED_WORDS } from './words/extra.ts';
import { ENGLISH, FRENCH } from './words/ldnoobw.ts';

/** A word of this many letters or fewer is matched as a whole word only, unless it is in `ANYWHERE_EVEN_SHORT`. */
const SHORT = 4;

/** The letters a digit can stand for. */
const LEET: Readonly<Record<string, string>> = {
    a: 'a4',
    b: 'b8',
    e: 'e3',
    g: 'g69',
    i: 'i1',
    l: 'l1',
    o: 'o0',
    s: 's5',
    t: 't7',
    z: 'z2'
};

/** A listed word as the letters and digits a name can hold. */
function letters(word: string): string {
    return foldName(word).replace(/[^a-z\d]/g, '');
}

/** A word as a pattern: each letter in any of its leetspeak forms, each as many times as the name likes. */
function pattern(word: string): string {
    return Array.from(word, (char) => `${LEET[char] ? `[${LEET[char]}]` : char}+`).join('');
}

const listed = [...ENGLISH, ...FRENCH, ...OWNER_WORDS].map(letters).filter((word) => word !== '');
const strong = new Set(ANYWHERE_EVEN_SHORT);
const anywhere = [
    ...listed.filter((word) => word.length > SHORT || strong.has(word)),
    ...RESERVED_ANYWHERE.map(letters)
];
const wordsOnly = [
    ...listed.filter((word) => word.length <= SHORT && !strong.has(word)),
    ...RESERVED_WORDS.map(letters)
];

const ANYWHERE = new RegExp([...new Set(anywhere)].map(pattern).join('|'));
// A whole word, digits around it allowed (ass2, 4dmin1)
const WHOLE_WORD = new RegExp(`^\\d*(?:${[...new Set(wordsOnly)].map(pattern).join('|')})\\d*$`);
const ALLOWED_WORDS = ALLOWED.map(letters).toSorted((a, b) => b.length - a.length);

/** Whether a name (already accepted by `checkName`) holds a listed or reserved word. */
export function isRefusedName(name: string): boolean {
    // Allowed words become a wall: what stands on either side can never join into a word
    const walled = ALLOWED_WORDS.reduce((text, word) => text.replaceAll(word, '|'), foldName(name));
    const compact = walled.replace(/[^a-z\d|]/g, '');
    const words = [compact, ...walled.split(/[^a-z\d]+/)].filter((word) => word !== '');
    return ANYWHERE.test(compact) || words.some((word) => WHOLE_WORD.test(word));
}
