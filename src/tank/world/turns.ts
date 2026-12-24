// A fish's half-turn: how each of its characters is drawn on the way from the straight fish to the fish turned round,
// in each style a fish's personality may take (personality.ts). Pure, no DOM: the world draws a turn's chances as it
// starts (drawTurn), the renderer asks where each character is at each frame (poseOf). Positions are in pixels from
// where each character started: dx along the way the fish swam, dy down.

import { BODIES, EYES, TAILS } from '../../../shared/fish.ts';
import { within } from './chance.ts';
import type { Range } from './chance.ts';

export const TURN_STYLES = ['u', 'stack', 'depth', 'ribbon', 'pivot', 'snap', 'scramble', 'leap'] as const;
export type TurnStyle = (typeof TURN_STYLES)[number];

/** What a turn is drawn for: how many characters the fish has, each one's width and the font's size, in pixels; how
 * far a U may rise or sink before it leaves the water, in pixels, as far as it likes if not said; how many characters
 * its head is, which turns in one piece, one if not said. */
export interface TurnShape {
    count: number;
    advance: number;
    size: number;
    room?: { up: number; down: number };
    head?: number;
}

/** Every range a turn draws from: sizes in em (times the font's size), times in seconds, shares from 0 to 1. Each is
 * set so its ends still look right on the shortest fish and the longest (src/tank/world/turns.test.ts). */
const RANGES = {
    /** The trains: the curve's radius, by style; how fast the head goes round it (em a second); how long the whole
     * turn may take, so a long fish does not drag and a short one does not rush. */
    curve: { u: [0.55, 0.9], stack: [0.5, 0.6], depth: [0.5, 0.75] },
    pace: [1.5, 2.2],
    train: [2.2, 4.5],
    /** In depth: the near side's size, the far side's, how much lower the near side is (em), how hazed the far one. */
    near: [1.2, 1.35],
    far: [0.75, 0.85],
    drop: [0.5, 0.7],
    haze: [0.3, 0.45],
    /** Ribbon and pivot: how long; how far behind the head it turns about (a share of the fish); how far the tail lags
     * behind the head (a share of the turn: none for the pivot); the pivot's swell. */
    ribbon: [1.4, 2.1],
    ribbonAxis: [0.35, 0.65],
    ribbonLag: [0.35, 0.65],
    pivot: [0.8, 1.2],
    pivotAxis: [0.2, 0.5],
    swell: [0.04, 0.08],
    /** Snap: how long, how high it hops (em), how hard it lands, and how far it sinks as it lands (em). */
    snap: [0.6, 0.8],
    hop: [0.3, 0.55],
    squash: [0.08, 0.16],
    sink: [0.05, 0.11],
    /** Scramble: how long; how often each character changes its noise; how many places its turn to settle may move. */
    scramble: [1.1, 1.6],
    flicker: [0.045, 0.09],
    shuffle: [-2, 2],
    /** Leapfrog: one jump, the wait between two (shortened for a fish that would take longer than `leapMost`), how much
     * the wait varies, the arc's height (em), how hard each character lands. */
    jump: [0.32, 0.42],
    gap: [0.09, 0.15],
    gapShift: [-0.25, 0.25],
    arc: [0.5, 0.8],
    land: [0.06, 0.14]
} as const satisfies Record<string, Range | Record<string, Range>>;

/** When each pose's phases come, as shares of the turn (a leapfrog's, of each character's flight): a phase starts at
 * `from` and lasts `over`. A scramble's places settle from `settle`; stacked or in depth, the side gone round comes
 * back on `back`. A snap hops on `hop`, shows turned from `turned`, lands on `land`, and stands taller by `stretch` at
 * its hop's top. A leapfrog's arc is `arc.shortest` of its height for the shortest way, `arc.shortest + arc.gain` for
 * the longest; it lands on `land`. */
const POSE = {
    settle: { from: 0.3, over: 0.5 },
    back: { from: 0.6, over: 0.4 },
    snap: { hop: { from: 0.1, over: 0.5 }, turned: 0.35, land: { from: 0.6, over: 0.25 }, stretch: 0.05 },
    leap: { arc: { shortest: 0.6, gain: 0.4 }, land: { from: 0.85, over: 0.15 } }
} as const;

/** How far into a phase a share is, 0 before it, 1 after it. */
const into = (share: number, { from, over }: { from: number; over: number }) => clamp((share - from) / over, 0, 1);

/** The longest a leapfrog may take, in seconds; how long a character settled in a scramble flashes. */
const LEAP_MOST = 2.4;
const FLASH = 0.12;
/** How much bigger or smaller the side of a ribbon or a pivot coming round or going back is, at most. */
const RIBBON_DEPTH = 0.2;
const PIVOT_DEPTH = 0.15;
/** How much lower the near side of a ribbon or pivot is, in em, at most; how hazed the far side, at most. */
const TWIST_DROP = 0.15;
const TWIST_HAZE = 0.35;
/** A character seen edge on, turning: never thinner than this share of its width. */
const EDGE = 0.1;
/** The noise a scramble shows: the characters fish are made of, and a few symbols. */
const NOISE = [...new Set([...TAILS, ...BODIES, ...EYES, '%&+/\\|$'].join(''))].join('');

interface TurnBase {
    count: number;
    advance: number;
    size: number;
    head: number;
    /** How long it takes. */
    seconds: number;
    /** Where the turned fish's head ends, from where its head started (dx along the way it swam, dy down). */
    end: { dx: number; dy: number };
}

/** The trains: the head swims round a curve of `radius`, the body after it. `side`: up (1) or down for a U, over or
 * under for a stack, toward the viewer (1) or away in depth; `length`: the head's way, until the tail has turned. */
interface TrainTurn extends TurnBase {
    style: 'u' | 'stack' | 'depth';
    radius: number;
    side: 1 | -1;
    length: number;
    near: number;
    far: number;
    drop: number;
    haze: number;
}

/** A turn about a point of the body, `axis` pixels behind the head: each character in turn (`lag`: how far the tail
 * waits, a share of the turn), or all at once; `spin`: which side comes round in front. */
interface TwistTurn extends TurnBase {
    style: 'ribbon' | 'pivot';
    axis: number;
    lag: number;
    spin: 1 | -1;
    deep: number;
    swell: number;
}

interface SnapTurn extends TurnBase {
    style: 'snap';
    hop: number;
    squash: number;
    sink: number;
}

/** Each character's own noise: when it settles, how often it changes, from which seed. */
interface ScrambleTurn extends TurnBase {
    style: 'scramble';
    settles: number[];
    flickers: number[];
    seed: number;
    noise: string;
}

/** When each character jumps, how long a jump takes, how high the longest one goes. */
interface LeapTurn extends TurnBase {
    style: 'leap';
    starts: number[];
    jump: number;
    arc: number;
    land: number;
}

export type Turn = TrainTurn | TwistTurn | SnapTurn | ScrambleTurn | LeapTurn;

/** Where a character is drawn, and how: moved (dx along the way the fish swam, dy down), scaled, nearer (`depth` from
 * -1 to 1: in front above 0), `haze` (0 to 1) into the water, `flash` (0 to 1) as it settles; the character `shown`
 * there (counted from the head), turned round or not, or `noise` in its place. */
export interface Pose {
    dx: number;
    dy: number;
    scaleX: number;
    scaleY: number;
    depth: number;
    haze: number;
    flash: number;
    turned: boolean;
    shown: number;
    noise?: string;
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);
const smooth = (share: number) => {
    const at = clamp(share, 0, 1);
    return at * at * (3 - 2 * at);
};
const sideOf = (random: () => number): 1 | -1 => (random() < 0.5 ? 1 : -1);

/** Draws a turn of `style` for a fish of `shape`: its chances, within RANGES. */
export function drawTurn(style: TurnStyle, random: () => number, shape: TurnShape): Turn {
    const { count, advance, size, head = 1 } = shape;
    const characters = Array.from({ length: count });
    const span = (count - 1) * advance;
    const base = { count, advance, size, head };
    if (style === 'u' || style === 'stack' || style === 'depth') {
        const radius = within(random, RANGES.curve[style]) * size;
        let side = sideOf(random);
        if (style === 'u') {
            // Up or down, the way there is room for; in place, stacked, with room for neither
            const room = shape.room ?? { up: Infinity, down: Infinity };
            const fits = (way: 1 | -1) => 2 * radius <= (way === 1 ? room.up : room.down);
            if (!fits(side)) side = side === 1 ? -1 : 1;
            if (!fits(side)) return drawTurn('stack', random, shape);
        }
        const length = count * advance + Math.PI * radius;
        const seconds = clamp(length / (size * within(random, RANGES.pace)), ...RANGES.train);
        const deep =
            style === 'depth'
                ? {
                      near: within(random, RANGES.near),
                      far: within(random, RANGES.far),
                      drop: within(random, RANGES.drop) * size,
                      haze: within(random, RANGES.haze)
                  }
                : { near: 1, far: 1, drop: 0, haze: 0 };
        const end = { dx: -count * advance, dy: style === 'u' ? -side * 2 * radius : 0 };
        return { ...base, style, seconds, end, radius, side, length, ...deep };
    }
    if (style === 'ribbon' || style === 'pivot') {
        const ribbon = style === 'ribbon';
        const seconds = within(random, ribbon ? RANGES.ribbon : RANGES.pivot);
        const axis = within(random, ribbon ? RANGES.ribbonAxis : RANGES.pivotAxis) * span;
        const lag = ribbon ? within(random, RANGES.ribbonLag) : 0;
        const spin = sideOf(random);
        const swell = ribbon ? 0 : within(random, RANGES.swell);
        const deep = ribbon ? RIBBON_DEPTH : PIVOT_DEPTH;
        return { ...base, style, seconds, end: { dx: -2 * axis, dy: 0 }, axis, lag, spin, deep, swell };
    }
    if (style === 'snap') {
        const seconds = within(random, RANGES.snap);
        const hop = within(random, RANGES.hop) * size;
        const squash = within(random, RANGES.squash);
        const sink = within(random, RANGES.sink) * size;
        return { ...base, style, seconds, end: { dx: -span, dy: 0 }, hop, squash, sink };
    }
    if (style === 'scramble') {
        const seconds = within(random, RANGES.scramble);
        // The place that will show the new head settles first, on the whole: the old tail's
        const settles = characters.map((_, fromHead) => {
            const rank = count - 1 - fromHead + within(random, RANGES.shuffle);
            return seconds * (POSE.settle.from + POSE.settle.over * clamp(rank / Math.max(count - 1, 1), 0, 1));
        });
        const flickers = characters.map(() => within(random, RANGES.flicker));
        const seed = Math.floor(random() * 2 ** 31);
        return {
            ...base,
            style,
            seconds,
            end: { dx: -span, dy: 0 },
            settles,
            flickers,
            seed,
            noise: NOISE
        };
    }
    const jump = within(random, RANGES.jump);
    const gap = Math.min(within(random, RANGES.gap), (LEAP_MOST - jump) / Math.max(count - 0.75, 1));
    const starts = characters.map((_, fromHead) => (fromHead ? (fromHead + within(random, RANGES.gapShift)) * gap : 0));
    const arc = within(random, RANGES.arc) * size;
    const land = within(random, RANGES.land);
    const seconds = Math.max(...starts) + jump;
    return { ...base, style, seconds, end: { dx: -(2 * count - 1) * advance, dy: 0 }, starts, jump, arc, land };
}

/** How far ahead of where its head was a turn of `style` may draw a character, in pixels, on a fish of `shape`: a
 * train's widest curve, the rest of its head past it; the tail of a ribbon or a pivot, swung round a point near the
 * head; none for the others, which turn backward. A fish turns at a wall this far before it. */
export function aheadOf(style: TurnStyle, shape: TurnShape): number {
    const span = (shape.count - 1) * shape.advance;
    const head = ((shape.head ?? 1) - 1) * shape.advance;
    switch (style) {
        case 'u':
        case 'stack':
            return Math.hypot(RANGES.curve[style][1] * shape.size, head);
        case 'depth':
            return Math.hypot(RANGES.curve.depth[1] * shape.size, head * RANGES.near[1]);
        case 'ribbon':
            return Math.max(1 - 2 * RANGES.ribbonAxis[0], 0) * span;
        case 'pivot':
            return Math.max(1 - 2 * RANGES.pivotAxis[0], 0) * span;
        default:
            return 0;
    }
}

/** A whole number from a seed, a character and a tick: the scramble's noise, the same for the same three. */
function mix(seed: number, fromHead: number, tick: number): number {
    let hash = seed ^ Math.imul(fromHead + 1, 374_761_393) ^ Math.imul(tick + 1, 668_265_263);
    hash = Math.imul(hash ^ (hash >>> 13), 1_274_126_177);
    return (hash ^ (hash >>> 16)) >>> 0;
}

const straight = (shown: number, turned: boolean): Pose => ({
    dx: 0,
    dy: 0,
    scaleX: 1,
    scaleY: 1,
    depth: 0,
    haze: 0,
    flash: 0,
    turned,
    shown
});

/** Where the character `fromHead` (counted from the head) is drawn, `seconds` into the turn: as it was at 0, as the
 * turned fish's at the end (moved to `turn.end`), exactly. A head of several characters turns in one piece, except in a
 * scramble, where they settle one by one, each in its place. */
export function poseOf(turn: Turn, fromHead: number, seconds: number): Pose {
    if (seconds <= 0) return straight(fromHead, false);
    if (seconds >= turn.seconds) return ended(turn, fromHead);
    if (fromHead < turn.head && turn.style !== 'scramble') return headPose(turn, fromHead, seconds);
    return posed(turn, fromHead, seconds);
}

/** Where a character of a head in one piece is drawn: the head goes where its last one does, the one that holds to the
 * body, so its neck never parts from it, and narrows about it as it comes round. */
function headPose(turn: Turn, fromHead: number, seconds: number): Pose {
    const neck = turn.head - 1;
    const pose = posed(turn, neck, seconds);
    const from = (neck - fromHead) * turn.advance;
    pose.dx += from * ((pose.turned ? -1 : 1) * pose.scaleX - 1);
    pose.shown = fromHead;
    return pose;
}

/** Where a character on its own is drawn, partway through the turn. */
function posed(turn: Turn, fromHead: number, seconds: number): Pose {
    const share = seconds / turn.seconds;
    switch (turn.style) {
        case 'u':
        case 'stack':
        case 'depth':
            return trainPose(turn, fromHead, share);
        case 'ribbon':
        case 'pivot':
            return twistPose(turn, fromHead, share);
        case 'snap':
            return snapPose(turn, fromHead, share);
        case 'scramble':
            return scramblePose(turn, fromHead, seconds);
        default:
            return leapPose(turn, fromHead, seconds);
    }
}

/** Whether this character is of a head several characters long: it narrows as it turns, where one alone flips. */
const inHead = ({ head }: Turn, fromHead: number): boolean => head > 1 && fromHead < head;

function trainPose(turn: TrainTurn, fromHead: number, share: number): Pose {
    const { advance } = turn;
    // The head goes on at an even pace, eased in and out a little
    const way = turn.length * (share / 2 + smooth(share) / 2) - fromHead * advance;
    const half = Math.PI * turn.radius;
    let along = way;
    let round = 0;
    let edge = 1;
    if (way > half) {
        along = half - way;
        round = 1;
    } else if (way > 0) {
        const angle = way / turn.radius;
        along = turn.radius * Math.sin(angle);
        round = (1 - Math.cos(angle)) / 2;
        edge = Math.max(Math.abs(Math.cos(angle)), EDGE);
    }
    const pose = straight(fromHead, round > 0.5);
    pose.dx = along + fromHead * advance;
    // Stacked or in depth, the side gone round comes back onto the fish's line, or its plane, as the tail comes round
    const back = round * (1 - smooth(into(share, POSE.back)));
    if (inHead(turn, fromHead)) pose.scaleX = edge;
    if (turn.style === 'u') pose.dy = -turn.side * 2 * turn.radius * round;
    else if (turn.style === 'stack') pose.dy = -turn.side * 2 * turn.radius * back;
    else {
        // The side gone round nearer and bigger, or farther, smaller and hazed
        const depth = turn.side * back;
        const scale = depth >= 0 ? 1 + (turn.near - 1) * depth : 1 + (1 - turn.far) * depth;
        pose.dy = turn.drop * depth;
        pose.scaleX = scale * edge;
        pose.scaleY = scale;
        pose.depth = depth;
        pose.haze = Math.max(-depth, 0) * turn.haze;
    }
    return pose;
}

function twistPose(turn: TwistTurn, fromHead: number, share: number): Pose {
    const { advance, count } = turn;
    const lead = count > 1 ? fromHead / (count - 1) : 0;
    const angle = Math.PI * smooth((share - turn.lag * lead) / (1 - turn.lag));
    const offset = turn.axis - fromHead * advance;
    const reach = Math.max(turn.axis, (count - 1) * advance - turn.axis, advance);
    const depth = (turn.spin * offset * Math.sin(angle)) / reach;
    const scale = 1 + turn.deep * depth;
    const pose = straight(fromHead, angle > Math.PI / 2);
    pose.dx = -offset * (1 - Math.cos(angle));
    pose.dy = TWIST_DROP * turn.size * depth;
    pose.scaleX = scale * Math.max(Math.abs(Math.cos(angle)), EDGE);
    pose.scaleY = scale * (1 + turn.swell * Math.sin(Math.PI * smooth(share)));
    pose.depth = depth;
    pose.haze = Math.max(-depth, 0) * TWIST_HAZE;
    return pose;
}

function snapPose(turn: SnapTurn, fromHead: number, share: number): Pose {
    const { advance, count } = turn;
    // Hops, flips at the top, lands with a squash
    const { snap } = POSE;
    const hop = Math.sin(Math.PI * into(share, snap.hop));
    const land = Math.sin(Math.PI * into(share, snap.land));
    const pose = straight(fromHead, share >= snap.turned);
    pose.dx = pose.turned ? 2 * fromHead * advance - (count - 1) * advance : 0;
    pose.dy = -turn.hop * hop + turn.sink * land;
    pose.scaleX = 1 + turn.squash * land;
    pose.scaleY = 1 - turn.squash * land + snap.stretch * hop;
    return pose;
}

function scramblePose(turn: ScrambleTurn, fromHead: number, seconds: number): Pose {
    const { count } = turn;
    const settle = turn.settles[fromHead] ?? turn.seconds;
    if (seconds >= settle) {
        const pose = straight(count - 1 - fromHead, true);
        pose.flash = Math.max(1 - (seconds - settle) / FLASH, 0);
        return pose;
    }
    const tick = Math.floor(seconds / (turn.flickers[fromHead] ?? RANGES.flicker[0]));
    return { ...straight(fromHead, false), noise: turn.noise[mix(turn.seed, fromHead, tick) % turn.noise.length] };
}

function leapPose(turn: LeapTurn, fromHead: number, seconds: number): Pose {
    const { advance, count } = turn;
    const start = turn.starts[fromHead] ?? 0;
    const flight = smooth((seconds - start) / turn.jump);
    const distance = (2 * count - 1 - 2 * fromHead) * advance;
    const { arc: height, land: landing } = POSE.leap;
    const arc = turn.arc * (height.shortest + (height.gain * distance) / ((2 * count - 1) * advance));
    const land = Math.sin(Math.PI * into(flight, landing));
    const pose = straight(fromHead, flight > 0.5);
    pose.dx = -distance * flight;
    pose.dy = -arc * Math.sin(Math.PI * flight);
    pose.scaleX = inHead(turn, fromHead) ? Math.max(Math.abs(Math.cos(Math.PI * flight)), EDGE) : 1;
    pose.scaleX += turn.land * land;
    pose.scaleY = 1 - turn.land * land;
    pose.depth = Math.sin(Math.PI * flight);
    return pose;
}

/** The pose at a turn's end: the character shown there in the turned fish, straight, its head at `turn.end`. */
function ended(turn: Turn, fromHead: number): Pose {
    // Turned round, the character `shown` lies `shown` widths from the new head, the other way
    const shown = turn.style === 'scramble' ? turn.count - 1 - fromHead : fromHead;
    const pose = straight(shown, true);
    pose.dx = turn.end.dx + (shown + fromHead) * turn.advance;
    pose.dy = turn.end.dy;
    return pose;
}
