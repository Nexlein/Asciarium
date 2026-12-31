// A fish's personality: the ways of its own it keeps all its life, read from its id, so it is the same on every
// screen and after every visit (docs/adr/0027-a-fish-turns-round-in-its-own-way.md,
// docs/adr/0031-a-fish-swims-in-its-own-way.md); the owner's fish alone draws other ways each time it comes
// (docs/adr/0070-the-owner-s-fish-never-swims-the-same.md). How it turns round (turns.ts) and how it swims: a style
// from a few for each, its settings drawn within that style's ranges, so no two fish swim quite alike. How long each
// stroke, rest or move lasts, which move comes next and where its mood's cycles start, the world draws as they come
// (sim/swim.ts). How it eats: how hungry it starts, how hungry it must be to go for a crumb, how quick it is to see one
// and get there, and how soon it is full and hungry again (sim/meals.ts; docs/adr/0038-feeding-the-fish.md). And its
// temper: a loner or not, curious, bold, soon tired (sim/minds.ts; docs/adr/0080-the-fish-have-a-mind-of-their-own.md).
import { drawCount, drawOne, seeded, shuffled, within } from './chance.ts';
import type { Random, Range } from './chance.ts';
import { TURN_STYLES } from './turns.ts';
import type { TurnStyle } from './turns.ts';

/** How its body waves (.fish-glyph in src/styles/tank/creatures.css): the head's share of the tail's sway, how fast the
 * share grows toward the tail (a power), how many characters one wave spans, and the tail's sway, in em. Each character
 * leans with the wave's slope (`leanOf`, line-element.ts). */
export interface Body {
    head: number;
    growth: number;
    span: number;
    sway: number;
}

export const GAITS = ['steady', 'strokes', 'rests'] as const;
/** How it goes: at an even pace; in strokes, each a burst then a glide, its body still; or now and then at rest. */
export type Gait = (typeof GAITS)[number];

export const PATHS = ['level', 'waves', 'roams'] as const;
/** Its way through the water: along its line, bobbing; in long waves up and down; or roaming to another height now
 * and then, about the one it likes. */
type PathStyle = (typeof PATHS)[number];

export const MOVES = ['sprint', 'pause', 'hop', 'bubbles'] as const;
/** A move it makes now and then: a sprint, a pause to look, a hop up, a few bubbles at once. */
export type Move = (typeof MOVES)[number];

/** How a fish swims. */
export interface Swim {
    /** From calm (0) to lively (1): sets its speed and its beat. */
    energy: number;
    body: Body;
    /** Radians per second of its body's wave at cruise. */
    beat: number;
    /** Pixels per second at cruise, on the middle plane (sim/entering.ts scales it to the fish's own). */
    speed: number;
    gait: Gait;
    path: {
        style: PathStyle;
        /** The height it likes, 0 the top, 1 the bottom: it starts there, and roams about it. */
        height: number;
        /** How far it rises and falls about its line, in pixels, and how fast, in radians per second; a second,
         * quicker wave of `wobble`'s share of it, `kick` times as fast, so its curve never quite repeats. */
        reach: number;
        rate: number;
        wobble: number;
        kick: number;
        /** How fast it climbs or dives to its next height, in the tank's heights per second. */
        climb: number;
    };
    /** How far it tilts its nose up as it climbs, down as it dives: degrees per pixel a second, at most `most`
     * degrees, eased in at `ease` per second. */
    tilt: { gain: number; most: number; ease: number };
    /** How far its mood takes its pace up or down (a share), over two slow cycles of these seconds. */
    mood: { swing: number; periods: readonly [number, number] };
    /** The moves it makes, and how often: one in `every` seconds, on average. */
    moves: { kinds: readonly Move[]; every: number };
    /** How often it turns round of its own accord (once in `wander` seconds, on average), how many seconds it takes to
     * speed up from rest, how hard it darts off a tap or in a sprint (a share of the tank's dash), and how readily it
     * lets a current carry it (a share of what the others do). */
    habits: { wander: number; start: number; dash: number; drift: number };
    /** A stroke's burst and its glide, shares of its cruise, and how quickly its pace eases from one stride to the
     * next, per second. */
    strides: { burst: number; glide: number; ease: number };
}

/** How a fish eats, as hunger goes from 0 (full) to 1 (starving). */
export interface Appetite {
    /** Its hunger as it comes into the water. */
    start: number;
    /** How hungry it must be to go for a crumb: low, a glutton; high, it lets most go by. */
    want: number;
    /** Seconds a crumb must be in the water before it sees it, and how far it sees one, in pixels. */
    notice: number;
    sight: number;
    /** How much faster than its cruise it swims to a crumb. */
    rush: number;
    /** How many crumbs fill it, and seconds from full to starving again. */
    bites: number;
    regrow: number;
}

/** What a fish is like among the others, each from 0 to 1 but the last. */
export interface Temper {
    /** How readily it joins others: low, a loner. */
    social: number;
    /** How readily it goes to look at what is new. */
    curious: number;
    /** How seldom another's fright takes it: 1, never. */
    bold: number;
    /** Seconds it swims before it needs a rest. */
    stamina: number;
}

export interface Personality {
    /** The style it turns round in; none for the owner's fish, which draws one for each turn. */
    turn: TurnStyle | undefined;
    swim: Swim;
    appetite: Appetite;
    temper: Temper;
}

interface BodyKind {
    head: Range;
    growth: Range;
    span: Range;
    sway: Range;
    quicker: number;
}

/** The body's kinds: supple, the whole body waving, an eel; the tail alone, a stiff body; a quiver, small and quick;
 * stiff, a flick at the tail's tip. Their ranges, and how much quicker each beats. */
const BODIES: readonly [BodyKind, ...BodyKind[]] = [
    { head: [0.4, 0.6], growth: [0.8, 1], span: [4, 6], sway: [0.12, 0.17], quicker: 0 },
    { head: [0, 0.05], growth: [2.5, 3.5], span: [10, 14], sway: [0.14, 0.2], quicker: 0.5 },
    { head: [0.15, 0.3], growth: [1.2, 1.6], span: [6, 9], sway: [0.06, 0.09], quicker: 2.5 },
    { head: [0, 0.02], growth: [4, 6], span: [14, 20], sway: [0.04, 0.06], quicker: 1.5 }
];

/** What sets the swim, the ranges each draw is taken in. Speed, beat, how quickly it speeds up, how hard it darts and
 * how well it holds against a current grow with the energy, from its calmest to its liveliest. A path's reach: a bob
 * for one level or roaming, long waves for the waves. */
const DRAWN = {
    speed: [12, 44],
    beat: [4, 9],
    reach: { level: [4, 10], waves: [14, 30], roams: [4, 10] },
    rate: { level: [0.3, 0.6], waves: [0.55, 1.05], roams: [0.3, 0.6] },
    wobble: { level: [0, 0.2], waves: [0.2, 0.35], roams: [0, 0.2] },
    kick: [2.3, 3.1],
    climb: [0.04, 0.1],
    tilt: { gain: [0.15, 0.5], most: [8, 16], ease: [2, 6] },
    mood: {
        swing: [0.15, 0.35],
        periods: [
            [20, 45],
            [45, 90]
        ]
    },
    moves: { count: 2, every: [30, 80] },
    habits: { wander: [20, 90], start: [2.4, 0.8], dash: [0.8, 1.2], drift: [1.3, 0.6] },
    strides: { burst: [1.15, 1.5], glide: [0.15, 0.45], ease: [1, 2.5] }
} as const;

/** How often the owner's fish turns round of its own accord, on average, in seconds: a few times in a visit of a minute
 * or two (VISITS, school.ts), so its styles show. */
const OWNERS_WANDER = [12, 35] as const;

/** The swim the maker's preview shows before its fish has an id, and the tests' fish swim: the tank's first, the same
 * for every fish. */
export const PLAIN_SWIM: Swim = {
    energy: 0.5,
    body: { head: 0.15, growth: 1.4, span: 10, sway: 0.07 },
    beat: 7,
    speed: 28,
    gait: 'steady',
    path: { style: 'level', height: 0.5, reach: 9, rate: 0.45, wobble: 0, kick: 1, climb: 0 },
    tilt: { gain: 0, most: 0, ease: 1 },
    mood: { swing: 0, periods: [60, 60] },
    moves: { kinds: [], every: Infinity },
    habits: { wander: 40, start: 0.6, dash: 1, drift: 1 },
    strides: { burst: 1.3, glide: 0.3, ease: 1.6 }
};

/** What sets the appetite, the ranges each draw is taken in; a fish is full after `bites` crumbs, a whole number
 * within its range. */
const APPETITE = {
    start: [0.35, 1],
    want: [0.15, 0.85],
    notice: [0.2, 1.4],
    sight: [180, 420],
    rush: [1.3, 2.2],
    bites: [2, 3],
    regrow: [70, 160]
} as const;

/** Seconds a fish swims before it needs a rest, drawn within these. */
const STAMINA = [100, 280] as const;

/** A whole number from a text, spread evenly (32-bit FNV-1a). */
function hashOf(text: string): number {
    let hash = 0x81_1c_9d_c5;
    for (let at = 0; at < text.length; at++) hash = Math.imul(hash ^ text.charCodeAt(at), 0x01_00_01_93);
    return hash >>> 0;
}

/** The point `share` of the way along a range, 0 its low end, 1 its high one. */
function along([low, high]: Range, share: number): number {
    return low + (high - low) * share;
}

/** Draws a swim: each style, then each setting within its ranges. */
function drawSwim(random: Random): Swim {
    const kind = drawOne(random, BODIES);
    const energy = random();
    const style = drawOne(random, PATHS);
    return {
        energy,
        body: {
            head: within(random, kind.head),
            growth: within(random, kind.growth),
            span: within(random, kind.span),
            sway: within(random, kind.sway)
        },
        beat: along(DRAWN.beat, energy) + kind.quicker,
        speed: along(DRAWN.speed, energy),
        gait: drawOne(random, GAITS),
        path: {
            style,
            height: random(),
            reach: within(random, DRAWN.reach[style]),
            rate: within(random, DRAWN.rate[style]),
            wobble: within(random, DRAWN.wobble[style]),
            kick: within(random, DRAWN.kick),
            climb: within(random, DRAWN.climb)
        },
        tilt: {
            gain: within(random, DRAWN.tilt.gain),
            most: within(random, DRAWN.tilt.most),
            ease: within(random, DRAWN.tilt.ease)
        },
        mood: {
            swing: within(random, DRAWN.mood.swing),
            periods: [within(random, DRAWN.mood.periods[0]), within(random, DRAWN.mood.periods[1])]
        },
        moves: { kinds: shuffled(MOVES, random).slice(0, DRAWN.moves.count), every: within(random, DRAWN.moves.every) },
        // Drawn last, so the ways drawn before keep each fish as it was
        habits: {
            wander: within(random, DRAWN.habits.wander),
            start: along(DRAWN.habits.start, energy),
            dash: along(DRAWN.habits.dash, energy),
            drift: along(DRAWN.habits.drift, energy)
        },
        strides: {
            burst: within(random, DRAWN.strides.burst),
            glide: within(random, DRAWN.strides.glide),
            ease: within(random, DRAWN.strides.ease)
        }
    };
}

/** Draws an appetite, each setting within its range. */
function drawAppetite(random: Random): Appetite {
    return {
        start: within(random, APPETITE.start),
        want: within(random, APPETITE.want),
        notice: within(random, APPETITE.notice),
        sight: within(random, APPETITE.sight),
        rush: within(random, APPETITE.rush),
        bites: drawCount(random, APPETITE.bites),
        regrow: within(random, APPETITE.regrow)
    };
}

/** Draws a temper, every one as likely. */
function drawTemper(random: Random): Temper {
    return { social: random(), curious: random(), bold: random(), stamina: within(random, STAMINA) };
}

/** A fish's personality, from its id. The owner's fish, dressed anew each time it comes (cast.ts), has other ways each
 * time too, from its id and its dress, turns round more often, and in a style drawn for each turn
 * (docs/adr/0070-the-owner-s-fish-never-swims-the-same.md). */
export function personalityOf({ id, dress }: { id: string; dress?: number | undefined }): Personality {
    const random = seeded(hashOf(id) ^ (dress ?? 0));
    const turn = drawOne(random, TURN_STYLES);
    const swim = drawSwim(random);
    // Drawn last, the temper after the rest, so the ways drawn before keep each fish as it was
    const appetite = drawAppetite(random);
    if (dress === undefined) return { turn, swim, appetite, temper: drawTemper(random) };
    const habits = { ...swim.habits, wander: within(random, OWNERS_WANDER) };
    return { turn: undefined, swim: { ...swim, habits }, appetite, temper: drawTemper(random) };
}
