// A fish: the closed lists of parts (docs/adr/0004-moderation.md: the server accepts nothing else), its public shape
// and its drawing. A part is its own id, so a list may gain an entry but never lose or change one: a stored fish would
// break.

export const TAILS = ['><', '}<', ']<', '>=', '>-', '>>'] as const;
export const BODIES = ['(', '{', '[', '#', '=', '~'] as const;
export const EYES = ['°', 'o', 'O', '*', '@', 'x'] as const;
/** How many times the body repeats. */
export const SIZES = [2, 3, 4] as const;
/** Colour ids: each theme gives its own value, `--fish-<id>` in src/styles/tokens.css. */
export const COLOURS = ['sea', 'kelp', 'coral', 'sand', 'lilac', 'ink'] as const;

type TailPart = (typeof TAILS)[number];
type BodyPart = (typeof BODIES)[number];
type EyePart = (typeof EYES)[number];
type FishSize = (typeof SIZES)[number];
type FishColour = (typeof COLOURS)[number];

export interface FishParts {
    tail: TailPart;
    body: BodyPart;
    eye: EyePart;
    size: FishSize;
    colour: FishColour;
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

/** The fish as one line of text: tail, body, eye, mouth when it swims right; turned round when it swims left. */
export function drawFish(parts: FishParts, facing: 'right' | 'left' = 'right'): string {
    const right = parts.tail + parts.body.repeat(parts.size) + parts.eye + MOUTH;
    if (facing === 'right') return right;
    return Array.from(right)
        .toReversed()
        .map((char) => TURNED[char] ?? char)
        .join('');
}

function isOneOf<T>(list: readonly T[], value: unknown): value is T {
    return (list as readonly unknown[]).includes(value);
}

/** The parts of an untrusted value, or undefined when one is missing or not in its list. */
export function readParts(value: unknown): FishParts | undefined {
    if (typeof value !== 'object' || value === null) return undefined;
    const { tail, body, eye, size, colour } = value as Record<string, unknown>;
    if (
        isOneOf(TAILS, tail) &&
        isOneOf(BODIES, body) &&
        isOneOf(EYES, eye) &&
        isOneOf(SIZES, size) &&
        isOneOf(COLOURS, colour)
    ) {
        return { tail, body, eye, size, colour };
    }
    return undefined;
}

const FISH_ID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

/** A fish id as the server makes it: `crypto.randomUUID()`, lower case. */
export function isFishId(value: unknown): value is string {
    return typeof value === 'string' && FISH_ID.test(value);
}
