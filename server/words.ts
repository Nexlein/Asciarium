// The word check of a name ([ADR 0004](../docs/adr/0004-moderation.md)), on the server only: it runs after `checkName`
// (shared/name.ts) has accepted the name, so every letter already folds to ASCII and no look-alike can hide a word.
//
// A name is cut into words at spaces and signs, and where a small letter meets a capital (BigFish: big, fish); each
// word folds as `foldName` does (lower case, accents off, æ to ae). Leetspeak stands for its letters (5h1t, nlgger,
// fvck), and a letter may repeat (fuuuck).
// - Listed words of 5 letters or more, and reserved names, are refused anywhere, across words too (b-a-s-t-a-r-d).
// - The strongest short words are refused inside any word (Fishfuck), not across two (Fish It swims).
// - Every short word, the reserved words and the owner's whole words are refused as whole words, alone or spelled over
//   several words in a row (Ass, A S S, BigAss, Fuc K, Dumbass; not Assia, Classic or Big Asset). Digits may stand
//   around them (Ass2), not alone (Fish 455).
// An allowed word excuses only a match that lies wholly inside it, within one word of the name: Twinkle and Therapist
// swim; Twinklefuck, Shitanche and The Rapist do not. An allowed entry of several words matches them whole, in a row.
// The lists cover English and French only, the site's two languages: a third needs its own list
// ([ADR 0046](../docs/adr/0046-two-languages-and-a-binary-switch.md)).
import { foldName } from '../shared/name.ts';
import {
    ALLOWED,
    ANYWHERE_EVEN_SHORT,
    OWNER_WORDS,
    RESERVED_ANYWHERE,
    RESERVED_WORDS,
    SITE_NAMES,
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

/** A letter as a pattern, in any of its forms. */
function forms(char: string): string {
    return LEET[char] ? `[${LEET[char]}]` : char;
}

/** A word as a pattern: each letter in any of its forms, repeated as often as the name likes. The shortest match is
 * taken, the one an allowed word may hold whole. A letter doubled in the word is one repeat of two or more: as two
 * repeats, a long run of it in a link splits between them in every way, hundreds of milliseconds of work. A single one
 * stays `+?`, the shortest form: V8 stops optimising a regex whose source is over 20,480 characters, several times
 * slower, and all the long words together come close. */
function pattern(word: string): string {
    return word.replace(
        /(.)\1*/g,
        (run, char: string) => `${forms(char)}${run.length > 1 ? `{${run.length},}` : '+'}?`
    );
}

/** A word as a pattern for anywhere in a text. Its first letter is taken once: where the text repeats it, the match
 * starts at the last one, not in the word before (Eric Conner), and a long run of it is not read again from each of
 * its letters. */
function anywhere(word: string): string {
    return forms(word.charAt(0)) + pattern(word.slice(1));
}

/** Finds a word at every place it starts, overlaps included. */
function finder(word: string): RegExp {
    return new RegExp(`(?=(${anywhere(word)}))`, 'g');
}

const listed = unique([...ENGLISH, ...FRENCH, ...OWNER_WORDS].map(letters));
const strong = unique(ANYWHERE_EVEN_SHORT.map(letters));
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

/** The check of a text against the listed words, and against the reserved names when `reserved`: whether it holds one.
 * Each kind of word gets one regex that tells fast whether anything matches, and finders, one per word, that say
 * where. */
function refuser(reserved: boolean): (text: string) => boolean {
    const long = unique([
        ...listed.filter((word) => word.length > SHORT),
        ...(reserved ? RESERVED_ANYWHERE.map(letters) : [])
    ]);
    const whole = unique([
        ...listed.filter((word) => word.length <= SHORT),
        ...strong,
        ...[...(reserved ? RESERVED_WORDS : []), ...WHOLE_WORDS].map(letters)
    ]);
    const anyLong = new RegExp(long.map(anywhere).join('|'));
    const anyStrong = new RegExp(strong.map(anywhere).join('|'));
    const longFinders = long.map(finder);
    const strongFinders = strong.map(finder);
    const wholeWord = new RegExp(`^\\d*(?:${whole.map(pattern).join('|')})\\d*$`);

    return (text) => {
        const { compact, words } = cut(text);
        const allowed = ALLOWED_ENTRIES.flatMap((entry) => places(entry, words));
        const counts = ({ start, end }: Span) => !allowed.some((range) => range.start <= start && end <= range.end);
        const found = (part: string, finders: readonly RegExp[], offset: number) =>
            finders.some((regex) => matches(part, regex, offset).some(counts));

        if (anyLong.test(compact) && found(compact, longFinders, 0)) return true;
        if (words.some(({ text: word, start }) => anyStrong.test(word) && found(word, strongFinders, start)))
            return true;
        return runs(words).some((run) => {
            const part = compact.slice(run.start, run.end);
            return /[a-z]/.test(part) && wholeWord.test(part) && counts(run);
        });
    };
}

/** Whether a name (already accepted by `checkName`) holds a listed or reserved word. */
export const isRefusedName = refuser(true);

/** Whether a link's words hold a listed word (server/links.ts). The reserved names stay out: they guard names that
 * pass for the site's, and the owner's own site is nexlein.dev. A host that passes for the site's is refused apart
 * (`holdsSiteName`). */
export const isRefusedLinkText = refuser(false);

const siteNames = new RegExp(SITE_NAMES.map(letters).map(anywhere).join('|'));

/** Whether a link's host or account name holds the site's or its owner's name, dressed up or not (nexle1n-dev.com,
 * asciarium-staff): server/links.ts refuses it unless it is the owner's own. */
export function holdsSiteName(text: string): boolean {
    return siteNames.test(cut(text).compact);
}
