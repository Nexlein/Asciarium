// A fish: the closed lists of parts (docs/adr/0004-moderation.md: the server accepts nothing else), its colours
// (docs/adr/0014-a-free-hue-per-part.md), its public shape and its drawing. A part is its own id, so a list may gain an
// entry but never lose or change one: a stored fish would break. A new field of a fish is optional, read with a default
// (`readParts`): the stored fish and every backup lack it (server/store/backup-v1.json); any other change bumps the
// backup's version (docs/adr/0017-backup-the-fish-only.md).
import { fieldsOf, isOneOf } from './json.ts';

export const TAILS = ['><', '}<', ']<', '>=', '>-', '>>'] as const;
export const BODIES = ['(', '{', '[', '#', '=', '~'] as const;
export const EYES = ['°', 'o', 'O', '*', '@', 'x'] as const;
/** How many times the body repeats. */
export const SIZES = [2, 3, 4] as const;

type TailPart = (typeof TAILS)[number];
type BodyPart = (typeof BODIES)[number];
type EyePart = (typeof EYES)[number];
type FishSize = (typeof SIZES)[number];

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
    /** The mouth takes the body's colour. */
    colours: { tail: PartColour; body: PartColour; eye: PartColour };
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
}

/** A run of characters drawn in one colour. */
export interface FishSegment {
    text: string;
    colour: PartColour;
}

const MOUTH = '>';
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

function turn(text: string): string {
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
    return right.toReversed().map(({ text, colour }) => ({ text: turn(text), colour }));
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

/** The parts of an untrusted value, or undefined when one is missing, not in its list, or not a colour. */
export function readParts(value: unknown): FishParts | undefined {
    const { tail, body, eye, size, colours } = fieldsOf(value) ?? {};
    if (!isOneOf(TAILS, tail) || !isOneOf(BODIES, body) || !isOneOf(EYES, eye) || !isOneOf(SIZES, size))
        return undefined;
    const { tail: tailColour, body: bodyColour, eye: eyeColour } = fieldsOf(colours) ?? {};
    if (!isPartColour(tailColour) || !isPartColour(bodyColour) || !isPartColour(eyeColour)) return undefined;
    return { tail, body, eye, size, colours: { tail: tailColour, body: bodyColour, eye: eyeColour } };
}

/** A fish from an untrusted value (an API answer, a backup file): its parts in their lists, a fish id, a whole number
 * from 0, a name, and the date as the server writes it (ISO 8601, UTC). Undefined when anything is off; whoever trusts
 * less checks more (server/store/backup.ts: the name rules, the clock). */
export function readFish(value: unknown): Fish | undefined {
    const parts = readParts(value);
    if (!parts) return undefined;
    const { id, number, name, createdAt } = value as Record<string, unknown>;
    if (!isFishId(id) || typeof number !== 'number' || !Number.isSafeInteger(number) || number < 0) return undefined;
    if (typeof name !== 'string' || typeof createdAt !== 'string') return undefined;
    const made = Date.parse(createdAt);
    if (Number.isNaN(made) || new Date(made).toISOString() !== createdAt) return undefined;
    const { tail, body, eye, size, colours } = parts;
    return { id, number, name, tail, body, eye, size, colours, createdAt };
}

const FISH_ID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

/** A fish id as the server makes it: `crypto.randomUUID()`, lower case. */
export function isFishId(value: unknown): value is string {
    return typeof value === 'string' && FISH_ID.test(value);
}
