// Feeding the fish (docs/adr/0038-feeding-the-fish.md): a pinch of crumbs, drawn from ranges, each sinking in its own
// way to the sand, where it rests till eaten there, or fades; and which crumb each hungry fish goes for. The world
// (meals.ts) steers the fish and lets them eat. Pure: no page.
import { between, drawCount, drawOne, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import { GLYPHS, glyph } from '../glyphs.ts';
import { clamp } from './place.ts';

/** A crumb in the water, from a pinch. Its place is the world's pixels, as a bubble's. */
export interface Crumb {
    /** Unique in its world: the renderer keys its element on it. */
    id: number;
    /** The pinch it came in. */
    pinch: number;
    x: number;
    y: number;
    /** Its character, and its size against a bubble's: the renderer draws it, in one style or another. */
    glyph: string;
    size: number;
    /** Seconds before it falls in, so a pinch trickles; then seconds in the water. */
    wait: number;
    age: number;
    /** Where its sway is centred across, and how it sinks and sways: pixels a second down, pixels either side, radians
     * a second, a phase, a drift across, and how fast the strongest current carries it, pixels a second. */
    centre: number;
    sink: number;
    sway: number;
    rate: number;
    phase: number;
    drift: number;
    carried: number;
    /** Seconds on the sand, once it got there; how long it rests there before it fades, and how long it fades. */
    rested: number | undefined;
    rest: number;
    fade: number;
    /** How much of it shows, 0 to 1: it fades on the sand before it goes. */
    opacity: number;
}

/** What the visitor asked for: when, and which fish went for its crumbs. */
export interface Pinch {
    id: number;
    t0: number;
    sought: Set<string>;
}

/** Crumbs at once, at most, in the water or on the sand: about four pinches. Past it a pinch drops only what there is
 * room for, then none, till some are eaten or fade on the sand; no crumb ever goes to make room. */
export const MAX_CRUMBS = 24;

/** A kind of crumb: how fast it sinks (pixels a second), how wide and how fast it sways (pixels either side, radians
 * a second), how it drifts across and how fast the strongest current carries it (pixels a second), and how big it is,
 * against a bubble. */
interface CrumbKind {
    sink: Range;
    sway: Range;
    rate: Range;
    drift: Range;
    carried: Range;
    size: Range;
}

/** A pinch: how many crumbs, how far they scatter about where it fell (pixels), how long the last one trickles after
 * the first (seconds). */
export const PINCH = { count: [3, 8], scatter: [10, 34], trickle: 0.35 } as const;
/** A pinch's kinds, each crumb drawn within its kind's ranges: flakes, which sink slowly and sway wide; pellets, which
 * sink fast and nearly straight, yet slower than a fish climbs to them (CHASE_CLIMB in swim.ts). */
const KINDS: readonly [CrumbKind, ...CrumbKind[]] = [
    { sink: [22, 34], sway: [6, 16], rate: [1.2, 2.4], drift: [-6, 6], carried: [46, 68], size: [0.75, 1.1] },
    { sink: [40, 55], sway: [1, 4], rate: [2, 3.5], drift: [-2, 2], carried: [26, 44], size: [1, 1.35] }
];

/** A crumb falls in slowly, as a flake on the surface, and sinks at its own pace after this many seconds. */
const SOAK = 0.8;
/** Seconds a crumb rests on the sand, then seconds it takes to fade, drawn for each crumb. */
const ON_SAND = { rest: [6, 10], fade: [1.5, 2.5] } as const;

/** Seconds a fish's mouth takes to open on a crumb and close again. */
export const GULP_TIME = 0.3;

/** How many fish may go for the same crumb: the first there eats it, the other turns to another. */
export const CHASERS = 2;

/** A pinch of crumbs, `pinch` its number, falling in at `x` across, at `top` down, their ids from `firstId`; `room`
 * of them at most. */
export function drawPinch(
    random: Random,
    at: { x: number; top: number },
    pinch: number,
    firstId: number,
    room: number
): Crumb[] {
    const kind = drawOne(random, KINDS);
    const count = Math.min(drawCount(random, PINCH.count), room);
    // How far this pinch scatters, a tight one or a wide one, then each crumb anywhere within it
    const scatter = within(random, PINCH.scatter);
    return Array.from({ length: count }, (_, k) => {
        const centre = at.x + between(random, -scatter, scatter);
        return {
            id: firstId + k,
            pinch,
            x: centre,
            y: at.top,
            glyph: glyph(random, GLYPHS.crumb),
            size: within(random, kind.size),
            wait: between(random, 0, PINCH.trickle),
            age: 0,
            centre,
            sink: within(random, kind.sink),
            sway: within(random, kind.sway),
            rate: within(random, kind.rate),
            phase: between(random, 0, 2 * Math.PI),
            drift: within(random, kind.drift),
            carried: within(random, kind.carried),
            rested: undefined,
            rest: within(random, ON_SAND.rest),
            fade: within(random, ON_SAND.fade),
            opacity: 1
        };
    });
}

/** Moves a crumb on by `seconds`: it sinks, sways and drifts, kept between `left` and `right`, till it rests on the
 * sand at `rest(x)`; there it fades. On its way down a current carries it, as hard as the water flows there, `flow`,
 * from -1 to 1. False once it has faded away. */
export function moveCrumb(
    crumb: Crumb,
    seconds: number,
    walls: { left: number; right: number },
    rest: (x: number) => number,
    flow: number
): boolean {
    if (crumb.wait > 0) {
        crumb.wait -= seconds;
        return true;
    }
    if (crumb.rested !== undefined) {
        crumb.rested += seconds;
        crumb.opacity = Math.min(Math.max(1 - (crumb.rested - crumb.rest) / crumb.fade, 0), 1);
        return crumb.rested < crumb.rest + crumb.fade;
    }
    crumb.age += seconds;
    const { left, right } = walls;
    crumb.centre = clamp(crumb.centre + (crumb.drift + crumb.carried * flow) * seconds, left, right);
    crumb.x = clamp(crumb.centre + crumb.sway * Math.sin(crumb.rate * crumb.age + crumb.phase), left, right);
    crumb.y += crumb.sink * Math.min(crumb.age / SOAK, 1) * seconds;
    const floor = rest(crumb.x);
    if (crumb.y >= floor) {
        crumb.y = floor;
        crumb.rested = 0;
    }
    return true;
}

/** Whether a crumb is in the water for a fish to take: fallen in, and not yet on the sand. */
export function inWater(crumb: Crumb): boolean {
    return crumb.wait <= 0 && crumb.rested === undefined;
}

/** A fish as feeding sees it: its mouth, how soon and how far it sees a crumb, and the heights its mouth reaches. */
export interface Eater {
    mouth: { x: number; y: number };
    notice: number;
    sight: number;
    reach: { top: number; bottom: number };
}

/** The crumb nearest this fish's mouth that it sees: in the water long enough, within its sight and at a height its
 * mouth reaches, and sought by fewer than CHASERS fish (`chasers`, by crumb id). None if there is none. */
export function mealFor(
    eater: Eater,
    crumbs: readonly Crumb[],
    chasers: ReadonlyMap<number, number>
): Crumb | undefined {
    let best: Crumb | undefined;
    let nearest = eater.sight;
    for (const crumb of crumbs) {
        if (!inWater(crumb) || !reaches(eater, crumb) || crumb.age < eater.notice) continue;
        if ((chasers.get(crumb.id) ?? 0) >= CHASERS) continue;
        const away = Math.hypot(crumb.x - eater.mouth.x, crumb.y - eater.mouth.y);
        if (away > nearest) continue;
        best = crumb;
        nearest = away;
    }
    return best;
}

/** A fish's head as feeding sees it: its front half across, and its mouth's height, as tall as the fish. */
export interface Head {
    left: number;
    right: number;
    y: number;
    height: number;
}

/** How far up or down from a fish's mouth it takes a crumb, against the fish's height. */
const MOUTH_REACH = 0.6;

/** Whether a crumb is at a fish's mouth: across its head, as wide as `head` says, and within MOUTH_REACH of the
 * fish's height up or down. A crumb by its front half is taken as well as one ahead: once past it, the fish would turn
 * round. */
export function atMouth(head: Head, crumb: Crumb): boolean {
    return crumb.x >= head.left && crumb.x <= head.right && Math.abs(crumb.y - head.y) <= head.height * MOUTH_REACH;
}

/** Whether a fish's mouth reaches a crumb's height. */
export function reaches(eater: Eater, crumb: Crumb): boolean {
    return crumb.y >= eater.reach.top && crumb.y <= eater.reach.bottom;
}

/** Whether a fish's mouth shows open, `gulp` seconds of its gulp left: the first half, then shut. */
export function mouthOpen(gulp: number): boolean {
    return gulp > GULP_TIME / 2;
}
