// A fish's name: the rules of docs/adr/0004-moderation.md that need no word list. The page runs them as the visitor
// types, the server runs them again; the reserved names and the word list are the server's alone (server/).

/** Longest raw input, in UTF-16 code units: refused before anything else runs on it. */
export const NAME_INPUT_MAX = 64;
/** Longest name, in code points, after normalisation (the shortest is one). */
export const NAME_MAX = 16;

export type NameError = 'empty' | 'too-long' | 'bad-character' | 'no-letter';
type NameResult = { ok: true; name: string } | { ok: false; error: NameError };

// Typographic apostrophes and the modifier letter apostrophe read as "'": French Apple keyboards type ’
const APOSTROPHES = /[\u2018\u2019\u02BC]/g;
// Latin letters only: ASCII, Latin-1 to Latin Extended-B and Latin Extended Additional (Vietnamese), minus the click
// letters U+01C0 to U+01C3 that pass for | and !. IPA, small capitals and the later Latin blocks stay out: they mostly
// serve as look-alikes. Then digits, space, - ' and _. The u flag, not v: Safari before 17 cannot parse a v regex,
// and the build does not rewrite it
const ALLOWED = /^(?:[a-zA-Z0-9 '_-]|(?=\p{L})[\u00C0-\u01BF\u01C4-\u024F\u1E00-\u1EFF])+$/u;
const LETTER = /\p{L}/u;

/** Length in code points: what the visitor sees as characters, the same count on the page and on the server. */
export function nameLength(name: string): number {
    return Array.from(name).length;
}

/** Normalises a raw name and checks it, in the order of ADR 0004. Only spaces are collapsed and trimmed: a tab, a
 * line break or an invisible character is refused, never dropped. */
export function checkName(raw: string): NameResult {
    if (raw.length > NAME_INPUT_MAX) return { ok: false, error: 'too-long' };
    const name = raw.normalize('NFKC').replace(APOSTROPHES, "'").replace(/ {2,}/g, ' ').replace(/^ | $/g, '');
    if (name === '') return { ok: false, error: 'empty' };
    if (!ALLOWED.test(name)) return { ok: false, error: 'bad-character' };
    if (nameLength(name) > NAME_MAX) return { ok: false, error: 'too-long' };
    if (!LETTER.test(name)) return { ok: false, error: 'no-letter' };
    return { ok: true, name };
}
