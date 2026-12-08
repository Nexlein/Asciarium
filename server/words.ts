// The word check of a name ([ADR 0004](../docs/adr/0004-moderation.md)), on the server only: it runs after `checkName`
// (shared/name.ts) has accepted the name, so every letter already folds to ASCII and no look-alike can hide a word.
//
// A name is cut into words at spaces and signs, and where a small letter meets a capital (BigFish: big, fish); each word
// folds as `foldName` does (lower case, accents off, æ to ae). Leetspeak stands for its letters (5h1t, nlgger, fvck),
// and a letter may repeat (fuuuck).
// - Listed words of 5 letters or more, and reserved names, are refused anywhere, across words too (b-a-s-t-a-r-d).
// - The strongest short words are refused inside any word (Fishfuck), not across two (Fish It swims).
// - Every short word, the reserved words and the owner's whole words are refused as whole words, alone or spelled over
//   several words in a row (Ass, A S S, BigAss, Fuc K, Dumbass; not Assia, Classic or Big Asset). Digits may stand around them (Ass2), not alone (Fish 455).
// An allowed word excuses only a match that lies wholly inside it, within one word of the name: Twinkle and Therapist
// swim; Twinklefuck, Shitanche and The Rapist do not. An allowed entry of several words matches them whole, in a row.
import { foldName } from '../shared/name.ts';
import {
    ALLOWED,
    ANYWHERE_EVEN_SHORT,
    OWNER_WORDS,
    RESERVED_ANYWHERE,
    RESERVED_WORDS,
    WHOLE_WORDS
} from './words/extra.ts';
import { ENGLISH, FRENCH } from './words/ldnoobw.ts';

/** A word of this many letters or fewer is matched as a whole word only, unless it is in `ANYWHERE_EVEN_SHORT`. */
const SHORT = 4;

/** What a name may write for each letter: digits, and the look-alike letters trolls swap in. */
const LEET: Readonly<Record<string, string>> = {
    a: 'a4',
    b: 'b8',
    e: 'e3',
    g: 'g69',
    i: 'i1l',
    l: 'l1',
    o: 'o0',
    s: 's5',
    t: 't7',
    u: 'uv',
    z: 'z2'
};

/** A part of the folded name: from `start` to `end` (excluded). */
interface Span {
    start: number;
    end: number;
}

/** A word of the name, folded. */
interface Word extends Span {
    text: string;
}

/** A listed word as the letters and digits a name can hold. */
function letters(word: string): string {
    return foldName(word).replace(/[^a-z\d]/g, '');
}

function unique(words: readonly string[]): string[] {
    return [...new Set(words.filter((word) => word !== ''))];
}

/** A word as a pattern: each letter in any of its forms, repeated as often as the name likes. The shortest match is
 * taken, the one an allowed word may hold whole. */
function pattern(word: string): string {
    return Array.from(word, (char) => `${LEET[char] ? `[${LEET[char]}]` : char}+?`).join('');
}

/** Finds a word at every place it starts, overlaps included. */
function finder(word: string): RegExp {
    return new RegExp(`(?=(${pattern(word)}))`, 'g');
}

const listed = unique([...ENGLISH, ...FRENCH, ...OWNER_WORDS].map(letters));
const strong = unique(ANYWHERE_EVEN_SHORT.map(letters));
const long = unique([...listed.filter((word) => word.length > SHORT), ...RESERVED_ANYWHERE.map(letters)]);
const whole = unique([
    ...listed.filter((word) => word.length <= SHORT),
    ...strong,
    ...[...RESERVED_WORDS, ...WHOLE_WORDS].map(letters)
]);

// One regex per kind tells fast whether anything matches; the finders, one per word, say where
const ANY_LONG = new RegExp(long.map(pattern).join('|'));
const ANY_STRONG = new RegExp(strong.map(pattern).join('|'));
const LONG = long.map(finder);
const STRONG = strong.map(finder);
const WHOLE = new RegExp(`^\\d*(?:${whole.map(pattern).join('|')})\\d*$`);
/** Each allowed entry as its folded words. */
const ALLOWED_ENTRIES = unique(ALLOWED.map((entry) => entry.split(/\s+/).map(letters).filter(Boolean).join(' '))).map(
    (entry) => entry.split(' ')
);

/** The folded name without separators, and its words. */
function cut(name: string): { compact: string; words: Word[] } {
    const words: Word[] = [];
    let compact = '';
    for (const piece of name.split(/[^\p{L}\p{N}]+/u)) {
        for (const raw of piece.split(/(?<=\p{Ll})(?=\p{Lu})/u)) {
            const text = letters(raw);
            if (text === '') continue;
            words.push({ start: compact.length, end: compact.length + text.length, text });
            compact += text;
        }
    }
    return { compact, words };
}

/** Where `text` stands inside a word of the name. */
function within(word: Word, text: string): Span[] {
    const found: Span[] = [];
    for (let at = word.text.indexOf(text); at !== -1; at = word.text.indexOf(text, at + 1)) {
        found.push({ start: word.start + at, end: word.start + at + text.length });
    }
    return found;
}

/** Where an allowed entry stands: one word inside any word of the name, several as whole words in a row. */
function places(entry: readonly string[], words: readonly Word[]): Span[] {
    const [first = '', ...rest] = entry;
    return words.flatMap((word, at) => {
        if (rest.length === 0) return within(word, first);
        const last = words[at + rest.length];
        const row = words.slice(at, at + entry.length).map(({ text }) => text);
        return last && row.join(' ') === entry.join(' ') ? [{ start: word.start, end: last.end }] : [];
    });
}

/** Every run of words in a row, one word or more. */
function runs(words: readonly Word[]): Span[] {
    return words.flatMap((first, at) => words.slice(at).map(({ end }) => ({ start: first.start, end })));
}

/** Where a word's finder matches in `text`, as spans of the name (`text` starts at `offset`). */
function matches(text: string, regex: RegExp, offset: number): Span[] {
    return Array.from(text.matchAll(regex), (match) => ({
        start: offset + match.index,
        end: offset + match.index + (match[1]?.length ?? 0)
    }));
}

/** Whether a name (already accepted by `checkName`) holds a listed or reserved word. */
export function isRefusedName(name: string): boolean {
    const { compact, words } = cut(name);
    const allowed = ALLOWED_ENTRIES.flatMap((entry) => places(entry, words));
    const counts = ({ start, end }: Span) => !allowed.some((range) => range.start <= start && end <= range.end);
    const found = (text: string, finders: readonly RegExp[], offset: number) =>
        finders.some((regex) => matches(text, regex, offset).some(counts));

    if (ANY_LONG.test(compact) && found(compact, LONG, 0)) return true;
    if (words.some(({ text, start }) => ANY_STRONG.test(text) && found(text, STRONG, start))) return true;
    return runs(words).some((run) => {
        const text = compact.slice(run.start, run.end);
        return /[a-z]/.test(text) && WHOLE.test(text) && counts(run);
    });
}
