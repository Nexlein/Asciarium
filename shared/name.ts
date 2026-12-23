// A fish's name: the rules of docs/adr/0004-moderation.md that need no word list. The API runs them on a new fish,
// then its reserved names and word list (server/words.ts). The backup import (server/store/backup.ts) only names the
// fish they would now refuse: a backup outlives them.

/** Longest raw input, in UTF-16 code units: refused before anything else runs on it. */
export const NAME_INPUT_MAX = 64;
/** Longest name, in code points, after normalisation (the shortest is one). */
export const NAME_MAX = 16;

/** Why the rules refuse a name: the API answers with it, and the page says it in words. */
export const NAME_ERRORS = ['empty', 'too-long', 'bad-character', 'no-letter'] as const;
export type NameError = (typeof NAME_ERRORS)[number];
type NameResult = { ok: true; name: string } | { ok: false; error: NameError };

// Read as "'": ´ (German and Spanish keyboards) before NFKC, which would split it into a space and an accent;
// ‘ ’ ʼ ʻ and ` after it, which makes ŉ into ʼn and full-width ｀ into `. French Apple keyboards type ’
const APOSTROPHES_BEFORE = /\u00B4/g;
const APOSTROPHES_AFTER = /[\u2018\u2019\u02BC\u02BB\u0060]/g;
// Read as "-": the hyphen and the non-breaking hyphen that word processors paste
const HYPHENS = /[\u2010\u2011]/g;
const ASCII_ALLOWED = /^[a-zA-Z0-9 '_-]$/;
const LETTER = /^\p{L}$/u;
const MARKS = /\p{M}/gu;
// Letters with no ASCII base once their accents are off, spelled out; every other letter must fold to ASCII
const SPELLED: Readonly<Record<string, string>> = {
    æ: 'ae',
    œ: 'oe',
    ø: 'o',
    ß: 'ss',
    ð: 'd',
    þ: 'th',
    đ: 'd',
    ł: 'l',
    ħ: 'h',
    ŋ: 'n',
    ı: 'i'
};

/** Length in code points: what the visitor sees as characters, the same count on the page and on the server. */
export function nameLength(name: string): number {
    return Array.from(name).length;
}

/** A name as the word check reads it: lower case, accents off, the letters above spelled in ASCII. A letter that does
 * not fold to ASCII (ƒ, ȝ, Cyrillic а) is refused by `checkName`, so no look-alike can hide a word from the server. */
export function foldName(name: string): string {
    return Array.from(name.toLowerCase().normalize('NFD').replace(MARKS, ''), (char) => SPELLED[char] ?? char).join('');
}

function isAllowed(char: string): boolean {
    return ASCII_ALLOWED.test(char) || (LETTER.test(char) && /^[a-z]+$/.test(foldName(char)));
}

/** A raw name as `checkName` reads it, before any check: apostrophes and hyphens made plain, NFKC, spaces collapsed and
 * trimmed. Only spaces: a tab, a line break or an invisible character stays, for the check to refuse. The page counts
 * the characters of this, so its count is the server's. */
export function normalName(raw: string): string {
    return raw
        .replace(APOSTROPHES_BEFORE, "'")
        .normalize('NFKC')
        .replace(APOSTROPHES_AFTER, "'")
        .replace(HYPHENS, '-')
        .replace(/ {2,}/g, ' ')
        .replace(/^ | $/g, '');
}

/** Normalises a raw name (`normalName`) and checks it, in the order of ADR 0004: a tab, a line break or an invisible
 * character is refused, never dropped. */
export function checkName(raw: string): NameResult {
    if (raw.length > NAME_INPUT_MAX) return { ok: false, error: 'too-long' };
    const name = normalName(raw);
    if (name === '') return { ok: false, error: 'empty' };
    if (!Array.from(name).every(isAllowed)) return { ok: false, error: 'bad-character' };
    if (nameLength(name) > NAME_MAX) return { ok: false, error: 'too-long' };
    if (!/\p{L}/u.test(name)) return { ok: false, error: 'no-letter' };
    return { ok: true, name };
}
