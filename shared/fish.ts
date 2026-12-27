// A fish: the closed lists of parts (docs/adr/0004-moderation.md: the server accepts nothing else), its colours
// (docs/adr/0014-a-free-hue-per-part.md), its public shape and its drawing. A part is its own id, so a list may gain an
// entry but never lose or change one: a stored fish would break. A new field of a fish is optional, read with a default
// (`readParts`, as `{ fin: DEFAULT, ...fields }` before its check over `SHAPED`): the stored fish and every backup
// lack it (server/store/backup-v1.json); any other change bumps the backup's version
// (docs/adr/0017-backup-the-fish-only.md).
import { fieldsOf, isOneOf, keysOf, recordOf } from './json.ts';
import { readLinks } from './links.ts';
import type { Links } from './links.ts';

export const TAILS = ['><', '}<', ']<', '>=', '>-', '>>'] as const;
export const BODIES = ['(', '{', '[', '#', '=', '~'] as const;
export const EYES = ['°', 'o', 'O', '*', '@', 'x'] as const;
/** How many times the body repeats. */
export const SIZES = [2, 3, 4] as const;

type TailPart = (typeof TAILS)[number];
type BodyPart = (typeof BODIES)[number];
type EyePart = (typeof EYES)[number];
type FishSize = (typeof SIZES)[number];

/** Each part with its closed list, in the order a fish is drawn, kept and sent: the one list that reading, cleaning
 * and drawing a fish at random go through. A part of `FishParts` missing here, or one here it lacks, fails the
 * typecheck. */
export const SHAPES = { tail: TAILS, body: BODIES, eye: EYES, size: SIZES } as const satisfies {
    readonly [Part in ShapedPart]: readonly FishParts[Part][];
};

export type ShapedPart = Exclude<keyof FishParts, 'colours'>;

/** The parts of `SHAPES`, in its order. */
export const SHAPED: ShapedPart[] = keysOf(SHAPES);

/** The parts that take a colour, in the order a fish keeps them and the maker shows them; the mouth takes the body's.
 * `FishParts` takes its colours from this list. */
export const COLOURED = ['tail', 'body', 'eye'] as const satisfies readonly ShapedPart[];

export type ColouredPart = (typeof COLOURED)[number];

/** The highest hue a part takes, in whole degrees: the next, 360, is 0 again. */
export const HUE_MAX = 359;

/** A part's colour: a hue in whole degrees, 0 to `HUE_MAX`, or "ink", the theme's text colour. The theme sets the
 * lightness and the chroma, so every hue reads in both themes (src/styles/tokens.css). */
type PartColour = number | 'ink';

export interface FishParts {
    tail: TailPart;
    body: BodyPart;
    eye: EyePart;
    size: FishSize;
    /** One per part of `COLOURED`. */
    colours: Record<ColouredPart, PartColour>;
}

/** A fish as the API sends it. */
export interface Fish extends FishParts {
    /** A random UUID: the cookie and the reports name a fish by it, never by its number. */
    id: string;
    /** Public, in the order fish were made, from #0 ([ADR 0012](../docs/adr/0012-fish-numbers.md)). */
    number: number;
    name: string;
    /** When it was made: ISO 8601, UTC. */
    createdAt: string;
    /** Where its maker may be found, as they left it: absent when they left none
     * ([ADR 0033](../docs/adr/0033-links-on-a-fish.md)). */
    links?: Links;
}

/** A run of characters drawn in one colour. */
export interface FishSegment {
    text: string;
    colour: PartColour;
}

export const MOUTH = '>';
// The characters that change when a fish turns round; every other one looks the same both ways
const TURNED: Readonly<Record<string, string>> = {
    '<': '>',
    '>': '<',
    '(': ')',
    ')': '(',
    '{': '}',
    '}': '{',
    '[': ']',
    ']': '['
};

/** These characters turned round, as they are drawn when their fish swims the other way. */
export function turned(text: string): string {
    return Array.from(text)
        .toReversed()
        .map((char) => TURNED[char] ?? char)
        .join('');
}

/** The fish as runs of one colour: tail, body, eye and mouth when it swims right; turned round when it swims left. */
export function fishSegments(parts: FishParts, facing: 'right' | 'left' = 'right'): FishSegment[] {
    const right: FishSegment[] = [
        { text: parts.tail, colour: parts.colours.tail },
        { text: parts.body.repeat(parts.size), colour: parts.colours.body },
        { text: parts.eye, colour: parts.colours.eye },
        { text: MOUTH, colour: parts.colours.body }
    ];
    if (facing === 'right') return right;
    return right.toReversed().map(({ text, colour }) => ({ text: turned(text), colour }));
}

/** The fish as one line of text. */
export function drawFish(parts: FishParts, facing: 'right' | 'left' = 'right'): string {
    return fishSegments(parts, facing)
        .map((segment) => segment.text)
        .join('');
}

function isPartColour(value: unknown): value is PartColour {
    return value === 'ink' || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= HUE_MAX);
}

/** A fish's parts and nothing else, in the order of `SHAPES` and `COLOURED`: the order the API sends them and the
 * stores keep them, whatever else the value carries. */
export function partsOf(parts: FishParts): FishParts {
    const colours = recordOf(COLOURED, (part) => parts.colours[part]);
    return { ...Object.fromEntries(SHAPED.map((part) => [part, parts[part]])), colours } as FishParts;
}

/** The parts of an untrusted value, or undefined when one is missing, not in its list, or not a colour. */
export function readParts(value: unknown): FishParts | undefined {
    const fields = fieldsOf(value);
    const colours = fieldsOf(fields?.colours);
    if (!fields || !colours) return undefined;
    if (!SHAPED.every((part) => isOneOf<unknown>(SHAPES[part], fields[part]))) return undefined;
    if (!COLOURED.every((part) => isPartColour(colours[part]))) return undefined;
    return partsOf(fields as unknown as FishParts);
}

/** A fish from an untrusted value (an API answer, a backup file): its parts in their lists, a fish id, a whole number
 * from 0, a name, and the date as the server writes it (ISO 8601, UTC). Undefined when anything is off; whoever trusts
 * less checks more (server/store/backup.ts: the name's length, the clock). */
export function readFish(value: unknown): Fish | undefined {
    const parts = readParts(value);
    const fields = fieldsOf(value);
    if (!parts || !fields) return undefined;
    const { id, number, name, createdAt, links } = fields;
    if (!isFishId(id) || typeof number !== 'number' || !Number.isSafeInteger(number) || number < 0) return undefined;
    if (typeof name !== 'string' || typeof createdAt !== 'string') return undefined;
    const made = Date.parse(createdAt);
    if (Number.isNaN(made) || new Date(made).toISOString() !== createdAt) return undefined;
    return { id, number, name, ...parts, createdAt, ...linksOf(links) };
}

/** A fish's `links` field from an untrusted value: the links it holds (readLinks), or no field when it holds none,
 * so a fish without links reads and stores as it did before links were. */
export function linksOf(value: unknown): { links?: Links } {
    const links = readLinks(value);
    return Object.keys(links).length > 0 ? { links } : {};
}

/** A number as an address writes it: digits only, no sign, no leading zero, ten at most. */
const NUMBER_TEXT = /^(?:0|[1-9]\d{0,9})$/;

/** A fish's public number as an address names it (`/fish/42` for its page, `/api/fish/42`), or undefined for anything
 * else: one number has one address, which the edge keeps once. */
export function readFishNumber(text: string): number | undefined {
    return NUMBER_TEXT.test(text) ? Number(text) : undefined;
}

const FISH_ID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

/** A fish id as the server makes it: `crypto.randomUUID()`, lower case. */
export function isFishId(value: unknown): value is string {
    return typeof value === 'string' && FISH_ID.test(value);
}
