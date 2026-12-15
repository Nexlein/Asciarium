// The tank's world, apart from the page (docs/adr/0018-tank-engine.md): plain data and functions, no DOM, so a test
// runs it in Node. Every length is a CSS pixel of the tank; the renderer measures, the world only moves things.
import { between, drawOne, drawUpTo, seeded } from './chance.ts';
import type { Random } from './chance.ts';
import { GULP_TIME, MAX_CRUMBS, atMouth, drawPinch, inWater, mealFor, moveCrumb, reaches } from './feeding.ts';
import type { Crumb, Eater, Head, Pinch } from './feeding.ts';
import { GLYPHS, glyph } from './glyphs.ts';
import { personalityOf } from './personality.ts';
import type { Gait, Move, Personality } from './personality.ts';
import { diveAt } from './launch.ts';
import { aheadOf, drawTurn, poseOf } from './turns.ts';
import type { Turn, TurnShape, TurnStyle } from './turns.ts';

/** A box in the tank, in pixels from its top left corner: a fish's, the words', the list's. */
export interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}

/**
 * Where a fish may swim, and where a bubble pops: pixels from the tank's top left corner. A fish's left edge stays
 * from `left`, its right edge up to `right`; its line's top from `top` to `bottom`, so the renderer sets `bottom` a
 * line above the floor.
 */
export interface Tank {
    left: number;
    right: number;
    top: number;
    bottom: number;
    surface: number;
    /** The bar's controls, floating on the water: a bubble that rises beneath them pops at their foot, never behind
     * their words. */
    bar?: { left: number; right: number; bottom: number };
    /** The sand's top, where a crumb comes to rest: pixels down, one every `step` pixels across from `left`. Without
     * it (a floor not drawn yet), crumbs rest a little under the fish's lowest line. */
    sand?: { left: number; step: number; tops: readonly number[] };
}

/** The plane a fish swims in: far (small, slow, hazed), middle, near (big, quick). */
export type Depth = 0 | 1 | 2;

export interface Swimmer {
    id: string;
    /** The fish's left edge and its line's top. */
    x: number;
    y: number;
    facing: 'right' | 'left';
    /** Measured by the renderer, in pixels, and again when the font or its size changes (then it calls `resize`). */
    width: number;
    /** Its line's height, in pixels: its font size, set by the renderer with its width. */
    height: number;
    /** How many characters its line has, all as wide. */
    count: number;
    /** Its ways, read from its id: how it turns round and how it swims. */
    personality: Personality;
    /** How far its own turn may reach ahead of its head, in pixels (`aheadOf`, turns.ts): measured with its size. */
    reach: number;
    depth: Depth;
    /** Pixels per second at cruise, on its plane. */
    speed: number;
    /** The half-turn under way, as drawn when it started (turns.ts), in its personality's style; none as it cruises
     * along its line. It faces its old way until the turn ends, then swims off from rest. */
    turn: Turn | undefined;
    /** Seconds into the turn. */
    turning: number;
    /** Its place in the height, 0 the top, 1 the bottom: the line follows it when the tank is resized. */
    lane: number;
    /** The line it bobs around, and how: pixels, and a phase so no two fish bob together. */
    line: number;
    bob: number;
    phase: number;
    /** The newest fish: its bubbles are marked, drawn in the signal colour, and always find room. */
    marked: boolean;
    /** Seconds to its next bubble. */
    nextBubble: number;
    /** Seconds of a dash still to go, once a tap startled it. */
    dash: number;
    /** How much of its speed it swims at: 1 free, easing down to 0 while it is held, and back up once let go, or from 0
     * once let into the water. */
    going: number;
    /** Where in its bob it was last free, from -1 (top) to 1 (bottom): held, it floats about there. */
    rest: number;
    /** Where its body's wave is, in radians: it beats with its pace, faster as it darts off, slower as it brakes. */
    beat: number;
    /** Its pace this step, all told: the share of its speed it swims at, which its body's wave follows (render.ts). */
    pace: number;
    /** Where its gait has it now: going, gliding or at rest, for this many seconds more. */
    stride: { kind: Stride; left: number };
    /** The share of its speed its gait and its moves ask for now, eased toward: 1 at cruise. */
    drive: number;
    /** Where its mood's two cycles start, in radians. */
    moods: readonly [number, number];
    /** A pause or a hop under way: seconds left of how many, and how high a hop goes, in pixels. Seconds to the next
     * move. */
    move: { kind: 'pause' | 'hop'; left: number; took: number; height: number } | undefined;
    nextMove: number;
    /** How far a hop lifts it now, in pixels. */
    lift: number;
    /** A roamer on its way to another height: from and to which lane, seconds into it and how long it takes. Seconds
     * to the next. */
    roam: { from: number; to: number; time: number; took: number } | undefined;
    nextRoam: number;
    /** How far its nose is up, in degrees: below 0, down. */
    pitch: number;
    /** A dive in from the surface under way (addFish): from how many pixels above its line (below 0, below it: a rise
     * from the floor), its nose down as far as `nose` degrees (below 0, up), seconds into it and how long it takes.
     * Falling from the sky first, it drops `fall.height` pixels more, gathering speed, for `fall.took` seconds, and
     * dives once it splashes in, `fall.bubbles` rising where it went in. */
    dive:
        | {
              height: number;
              nose: number;
              time: number;
              took: number;
              fall?: { height: number; time: number; took: number; bubbles: number };
          }
        | undefined;
    /** On its way out of the tank, swapped out (leaveBy): past the wall it heads for, or up to the surface or down to
     * the floor, `height` pixels from its line (below 0, down), its nose down as far as `nose` degrees (below 0, up),
     * `time` seconds into `took`. It swims no other way meanwhile: no turn, move, roam or crumb, nor a tap's dash. */
    exit:
        | { way: 'side'; toward: Swimmer['facing']; beyond: number }
        | { way: 'up' | 'down'; height: number; nose: number; time: number; took: number }
        | undefined;
    /** How hungry it is, from 0 (full) to 1 (starving): it grows back in its own time (`appetite.regrow`). */
    hunger: number;
    /** The crumb it goes for, by id, if any (feeding.ts), and the lane it swam in before, to go back to after. */
    meal: number | undefined;
    home: number | undefined;
    /** Seconds left of its gulp, its mouth open then shut on a crumb; seconds it still swims slower, full. */
    gulp: number;
    sated: number;
}

/** Where a fish's gait has it: going, gliding (its body still) or at rest. */
type Stride = 'go' | 'glide' | 'rest';

/** A ring on the water where the pointer passed or tapped: the light field draws it, spreading and fading. */
interface Ripple {
    x: number;
    y: number;
    /** The world's time when it started. */
    t0: number;
}

export interface Bubble {
    /** Unique in its world: the renderer keys its element on it. */
    id: number;
    x: number;
    y: number;
    /** What it shows now, one of its `looks`: four round things, smallest first, as it rises, then a star as it pops
     * at the surface. Each bubble draws its own. */
    glyph: string;
    looks: string;
    /** How far its halo spreads, 0 to 1. */
    glow: number;
    /** Blown by the newest fish. */
    marked: boolean;
    /** Where it started, how long it has risen, how fast, and its sway's phase. */
    from: number;
    life: number;
    rise: number;
    phase: number;
    /** Seconds its star still shows, once it reached the surface. */
    popping: number | undefined;
}

/** A spot on the floor that lets bubbles out now and then: an anemone. */
interface Vent {
    x: number;
    y: number;
    /** Seconds between two bursts, on average, and to the next one. */
    every: number;
    next: number;
}

export interface World {
    tank: Tank;
    /** Seconds simulated. */
    t: number;
    fish: Swimmer[];
    /** The fish the visitor looks at (hovered, tapped, focused): it brakes to a stop and floats there. One at a time,
     * like its card. */
    held: string | undefined;
    bubbles: Bubble[];
    vents: Vent[];
    ripples: Ripple[];
    /** The id the next bubble takes. */
    bubbleId: number;
    random: () => number;
    /** The vents' own sequence, for their timing and their bubbles' looks: they are set at each layout and blow before
     * the fish list arrives, both when the page says, so drawing them from `random` would change the fish drawn
     * after. */
    ventRandom: Random;
    /** Time received but not simulated yet: less than one step. */
    pending: number;
    /** The crumbs in the water or on the sand, the pinches the visitor gave not yet told of, and the ids the next crumb
     * and the next pinch take. */
    crumbs: Crumb[];
    pinches: Pinch[];
    crumbId: number;
    pinchId: number;
}

/** One step of the world, in seconds: as often as most screens draw. */
export const STEP = 1 / 60;
/** The longest gap between two frames the world plays, in seconds. */
const MAX_GAP = 0.25;
// The cruise speed of each plane, against the middle one
const DEPTH_SPEED = [0.55, 0.85, 1.15] as const;
/** Seconds a fish coasts on at the start of a turn, slowing to a stop: the turn itself moves its characters. */
const COAST = 0.35;
/** Seconds a held fish takes to brake from its cruise to a stop; a fish let go speeds up again in its own time
 * (`habits.start` of its swim). */
const BRAKE_TIME = 0.4;
/** How much of its bob a held fish keeps, about where it was caught: a float of a few pixels, so a mouse kept still
 * stays on it. */
const HELD_BOB = 0.2;
/** A held fish keeps its body beating gently, at this share of its beat; one darting off beats faster, its pace
 * counted up to this many times its cruise. */
const HELD_BEAT = 0.3;
const MOST_BEAT = 2;
/** Bubbles at once, at most; the ordinary ones stop short, so the newest fish's stream always finds room. */
const MAX_BUBBLES = 30;
const ORDINARY_BUBBLES = 20;
/** How long a popped bubble's star shows, in seconds. */
const POP_TIME = 0.18;
/** Ripples at once, at most, and how long each lasts, in seconds. */
const MAX_RIPPLES = 8;
export const RIPPLE_LIFE = 3.5;
/** A tap startles the fish this close to it, in pixels, from the middle of its line: they dart off for DASH_TIME
 * seconds, at up to 1 + DASH_BOOST times their speed, more or less as hard as each darts (`habits.dash`). */
const STARTLE_RADIUS = 140;
const DASH_TIME = 1.5;
const DASH_BOOST = 2.5;
/** A fish going for a crumb climbs or dives toward it this many pixels a second, at most: faster than a crumb sinks
 * (KINDS in feeding.ts). Done, it goes back to its lane, this many lanes a second at most. One full swims SATED_SLOW
 * slower, easing back to its pace over SATED_TIME seconds; full is a hunger under FULL. */
const CHASE_CLIMB = 80;
const HOME_CLIMB = 0.08;
const SATED_SLOW = 0.35;
const SATED_TIME = 20;
const FULL = 0.05;
/** A fish leaving past a wall swims at this many times its cruise, at its gait's best: it is on its way. */
export const EXIT_RUSH = 2.5;
/** Crumbs with no sand under them rest this many pixels under the fish's lowest line. */
const UNDER_FISH = 40;
/** Seconds after a pinch falls in before the fish that went for it are told: as long as the crumbs take to sink
 * among them, and the fish to see them. */
const NEWS_AFTER = 5;
/** How many places across a new fish tries, at most, to start clear of the others. */
const PLACES = 12;
/** A fish starts in the emptiest lane this far, in the tank's heights, from the height it likes; a roamer roams as far
 * about it, every so many seconds, taking at least a second to get there. */
const AROUND = 0.3;
const ROAM_WAIT = [6, 14] as const;
/** How much of its speed a gait asks for, going and at rest (a stroke's burst and glide are the fish's own,
 * `strides`); how many seconds each stride lasts. */
const STRIDES = {
    go: 1,
    rest: 0.12,
    strokes: { go: [0.5, 1.4], glide: [0.8, 2.2] },
    rests: { go: [5, 12], rest: [1.5, 4] }
} as const;
/** The moves: how long a sprint darts, how long a pause lasts, how long a hop takes and how high it goes (in the
 * fish's heights), how many bubbles at once and how far apart, in pixels. The next move comes in half to one and a
 * half times its fish's wait. */
const MOVING = {
    sprint: [0.6, 1],
    pause: [1, 2.5],
    hop: { time: 1, height: [0.6, 1.2] },
    bubbles: { count: [2, 3], apart: [8, 14] }
} as const;

/** This value kept between `low` and `high`; `low` when there is no room between them. */
export function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/** How far a fish's left edge may travel: none in a tank narrower than the fish, which then stays at the left wall. */
function room(tank: Tank, width: number): number {
    return Math.max(tank.right - width - tank.left, 0);
}

/** Whether a fish is still past a wall, coming in (addFish): out of the tank, and out of sight. */
function pastWall(tank: Tank, fish: Pick<Swimmer, 'x' | 'width'>): boolean {
    return fish.x < tank.left || fish.x > tank.left + room(tank, fish.width);
}

/** Whether a fish swims in sight: past no wall, and done diving in or rising from the floor (addFish). */
export function inSight(world: World, fish: Swimmer): boolean {
    return !fish.dive && !pastWall(world.tank, fish);
}

/** How fast a fish of these ways cruises on this plane, in pixels a second. */
export function cruiseOf(personality: Personality, depth: Depth): number {
    return personality.swim.speed * DEPTH_SPEED[depth];
}

/** Sets the vents' sequence apart from the world's. */
const VENT_SALT = 0x5e_a7_e5_75;

export function createWorld(seed: number, tank: Tank): World {
    return {
        tank,
        t: 0,
        fish: [],
        held: undefined,
        bubbles: [],
        vents: [],
        ripples: [],
        bubbleId: 0,
        random: seeded(seed),
        ventRandom: seeded(seed ^ VENT_SALT),
        pending: 0,
        crumbs: [],
        pinches: [],
        crumbId: 0,
        pinchId: 0
    };
}

/**
 * How a fish comes into the water (launch.ts), its line's middle at `middle`, its bob about there. `at` a point, as the
 * maker's preview swam it there: its nose at `nose` across, the way it faces, as fast as it swims there (pixels a
 * second; its cruise at most). `in` past the wall behind it, at cruise: `beyond` pixels and `after` seconds of its swim
 * further out than the wall. `dive` in from the surface: `across` the tank, a share of its room from the wall behind
 * it, down to its line in `took` seconds, its nose down as far as `nose` degrees, `bubbles` rising where it went in.
 * `fall` from the sky, `height` pixels above where a dive starts, splashing in after `fell` seconds, then a dive.
 * `rise` from the floor, as across the tank, up to its line in `took` seconds, its nose up as far as `nose` degrees.
 */
export type Launch = { middle: number; facing: Swimmer['facing'] } & (
    | { way: 'at'; nose: number; speed: number }
    | { way: 'in'; beyond: number; after: number }
    | { way: 'dive'; across: number; took: number; nose: number; bubbles: number }
    | { way: 'fall'; across: number; took: number; nose: number; bubbles: number; height: number; fell: number }
    | { way: 'rise'; across: number; took: number; nose: number }
);

/** Where a fish let in starts across, its left edge: its nose at the point, in the tank; past the wall behind it, as
 * far as it swims in `after` seconds beyond it; or across the tank from that wall, diving, falling or rising. */
function launchX(tank: Tank, fish: Pick<Swimmer, 'width' | 'speed'>, from: Launch): number {
    const right = from.facing === 'right';
    if (from.way === 'at')
        return clamp(right ? from.nose - fish.width : from.nose, tank.left, tank.left + room(tank, fish.width));
    if (from.way !== 'in') {
        const behind = from.across * room(tank, fish.width);
        return right ? tank.left + behind : tank.left + room(tank, fish.width) - behind;
    }
    const out = from.beyond + fish.speed * from.after;
    return right ? tank.left - fish.width - out : tank.right + out;
}

/** A dive starts with its line's top this share of its height below the surface: just under it. */
const DIVE_UNDER = 0.25;

/** How far above a line at `level` a fish of this `height` is just under the surface, as a dive starts (`up`); below 0,
 * how far below it the bottom of the water is (`down`). */
function heightTo(tank: Tank, height: number, level: number, way: 'up' | 'down'): number {
    return way === 'up' ? Math.max(level - tank.surface - height * DIVE_UNDER, 0) : level - tank.bottom;
}

/** The dive of a fish let in from the surface, the sky or the floor, its line at `level`: from just under the surface,
 * as far above where it levels out, after a fall of `from.height` from the sky down to there; or up from the bottom of
 * the water. */
function diveFrom(tank: Tank, height: number, level: number, from: Launch): Swimmer['dive'] {
    if (from.way === 'at' || from.way === 'in') return undefined;
    const { took, nose } = from;
    if (from.way === 'rise') return { height: heightTo(tank, height, level, 'down'), nose: -nose, time: 0, took };
    const under = heightTo(tank, height, level, 'up');
    const fall =
        from.way === 'fall' ? { height: from.height, time: 0, took: from.fell, bubbles: from.bubbles } : undefined;
    return { height: under, nose, time: 0, took, ...(fall && { fall }) };
}

/** A fish breaks the surface: a ring on the water above it, and `bubbles` where it went in, rising back. */
function splash(world: World, fish: Swimmer, bubbles: number): void {
    const middle = fish.x + fish.width / 2;
    ripple(world, middle, world.tank.surface);
    for (let k = 0, at = fish.y; k < bubbles; k++, at += between(world.random, ...MOVING.bubbles.apart))
        blow(world, middle, at, fish.marked, world.random);
}

/** A fish joins the world, cruising in the emptiest stretch of water about the height it likes, clear of the others,
 * facing either way; or let into the water `from` somewhere (Launch), at the lane nearest the height asked for, where
 * its bob has it there now. Its personality is its id's, unless one is given (a test's). */
export function addFish(
    world: World,
    fish: {
        id: string;
        width: number;
        height: number;
        count: number;
        depth: Depth;
        marked?: boolean;
        personality?: Personality;
    },
    from?: Launch
): Swimmer {
    const { tank, random } = world;
    const marked = fish.marked ?? false;
    const personality = fish.personality ?? personalityOf(fish.id);
    const { swim: ways } = personality;
    const bob = ways.path.reach;
    const speed = cruiseOf(personality, fish.depth);
    const drawnLane = from ? 0 : emptiestLane(world, ways.path.height);
    const phase = between(random, 0, 2 * Math.PI);
    const going = from?.way === 'at' ? clamp(from.speed / speed, 0, 1) : 1;
    // Let in, its line where its bob puts its top half its height above the middle asked for, at this time
    const lane = from
        ? laneAt(
              tank,
              from.middle - fish.height / 2 - bob * bobReach(going) * sway({ phase, personality }, world.t),
              bob
          )
        : drawnLane;
    const line = lineOf(tank, lane, bob);
    const level = bobbed(
        { line, bob, phase, going, rest: 0, lift: 0, personality, dive: undefined, exit: undefined },
        world.t
    );
    const dive = from && diveFrom(tank, fish.height, level, from);
    const y = level - (dive ? dive.height + (dive.fall?.height ?? 0) : 0);
    const swimmer: Swimmer = {
        ...fish,
        x: from ? launchX(tank, { width: fish.width, speed }, from) : clearPlace(world, { ...fish, y }),
        y,
        facing: from?.facing ?? (random() < 0.5 ? 'right' : 'left'),
        speed,
        personality,
        reach: 0,
        turn: undefined,
        turning: 0,
        lane,
        line,
        bob,
        phase,
        marked,
        // Its first bubble comes sooner than the next ones
        nextBubble: bubbleWait(marked, random) / 2,
        dash: 0,
        going,
        rest: 0,
        // Out of step with the others, as its bob
        beat: phase,
        pace: going,
        stride: { kind: 'go', left: strideTime(random, ways.gait, 'go') },
        drive: 1,
        moods: [between(random, 0, 2 * Math.PI), between(random, 0, 2 * Math.PI)],
        move: undefined,
        nextMove: moveWait(random, ways.moves.every),
        lift: 0,
        roam: undefined,
        nextRoam: between(random, ...ROAM_WAIT),
        pitch: dive ? -dive.nose : 0,
        dive,
        exit: undefined,
        hunger: personality.appetite.start,
        meal: undefined,
        home: undefined,
        gulp: 0,
        sated: 0
    };
    if (from?.way === 'dive') splash(world, swimmer, from.bubbles);
    swimmer.reach = aheadOf(personality.turn, shapeOf(tank, swimmer));
    world.fish.push(swimmer);
    return swimmer;
}

/** Where a new fish starts across: the first place drawn where its text keeps its own height (over a character and a
 * half) from every fish's text level with it, else the one farthest from them. Held still, fish stay where they start,
 * and nothing moves to tell the planes apart: on any plane, their texts must not mash together. */
function clearPlace(world: World, fish: Pick<Swimmer, 'width' | 'height' | 'y'>): number {
    const { tank, random } = world;
    const level = world.fish.filter((other) => other.y < fish.y + fish.height && fish.y < other.y + other.height);
    let best = tank.left;
    let bestGap = -Infinity;
    for (let i = 0; i < PLACES && bestGap < fish.height; i++) {
        const x = tank.left + random() * room(tank, fish.width);
        // The narrowest gap to a fish level with it, in pixels: below 0 where they cross
        const gap = Math.min(...level.map((other) => Math.max(other.x - x - fish.width, x - other.x - other.width)));
        if (gap > bestGap) {
            best = x;
            bestGap = gap;
        }
    }
    return best;
}

/** The middle of the widest gap between the lanes taken, `AROUND` the height a fish likes, give or take a tenth of it,
 * so the fish spread out. */
function emptiestLane(world: World, likes: number): number {
    const low = Math.max(likes - AROUND, 0);
    const high = Math.min(likes + AROUND, 1);
    const taken = world.fish.map((fish) => fish.lane).filter((lane) => lane > low && lane < high);
    let start = low;
    let gap = 0;
    let previous = low;
    for (const lane of [...taken.toSorted((a, b) => a - b), high]) {
        if (lane - previous > gap) {
            start = previous;
            gap = lane - previous;
        }
        previous = lane;
    }
    return start + gap * between(world.random, 0.4, 0.6);
}

/** The lane whose line is nearest `y`: the top or the bottom one, from beyond the water. */
function laneAt(tank: Tank, y: number, bob: number): number {
    const span = tank.bottom - tank.top - 2 * bob;
    return span > 0 ? clamp((y - tank.top - bob) / span, 0, 1) : 0;
}

/** The line of a lane: its bob stays inside the tank, unless the tank is lower than the bob. */
function lineOf(tank: Tank, lane: number, bob: number): number {
    return tank.top + bob + lane * Math.max(tank.bottom - tank.top - 2 * bob, 0);
}

/** Seconds to a fish's next bubble: the newest blows a stream, the others one now and then. */
function bubbleWait(marked: boolean, random: () => number): number {
    return marked ? between(random, 0.6, 1.4) : between(random, 6, 18);
}

/** A bubble's looks: four round things, from one of the three smallest up a step or two each time, as far as the
 * family leaves room, then a star. */
export function bubbleLooks(random: Random): string {
    const round = Array.from(GLYPHS.round);
    const sizes = [Math.floor(random() * 3)];
    while (sizes.length < 4) {
        // Room for the steps still to come
        const most = round.length - 1 - sizes.at(-1)! - (3 - sizes.length);
        sizes.push(sizes.at(-1)! + Math.min(most, 1 + Math.floor(random() * 2)));
    }
    return sizes.map((size) => round[size]).join('') + glyph(random, GLYPHS.star);
}

/** Lets out a bubble, unless the tank holds enough already, its looks drawn from `random`: the fish's or the vents'.
 * Drawn either way, so how many bubbles the vents have out never changes what the fish draw next. */
function blow(world: World, x: number, y: number, marked: boolean, random: Random): void {
    const looks = bubbleLooks(random);
    const glow = random();
    const rise = between(random, 34, 52);
    const phase = between(random, 0, 2 * Math.PI);
    if (world.bubbles.length >= (marked ? MAX_BUBBLES : ORDINARY_BUBBLES)) return;
    world.bubbles.push({
        id: world.bubbleId++,
        x,
        y,
        glyph: looks[0]!,
        looks,
        glow,
        marked,
        from: y,
        life: 0,
        rise,
        phase,
        popping: undefined
    });
}

/** The floor's anemones and chests: each lets out a burst of one to four bubbles now and then, the first anywhere in
 * its first wait and a half, so the tank never opens on every one at once. */
export function setVents(world: World, spots: readonly { x: number; y: number }[]): void {
    world.vents = spots.map(({ x, y }) => {
        const every = between(world.ventRandom, 2.2, 4.2);
        return { x, y, every, next: between(world.ventRandom, 0, 1.5 * every) };
    });
}

/** Which of its looks a bubble shows, risen this far to the surface, 0 to 1: the first ends a little past a tenth. */
function bubbleStage(risen: number): number {
    if (risen < 0.12) return 0;
    if (risen < 0.4) return 1;
    if (risen < 0.75) return 2;
    return 3;
}

/** Where a bubble at this x pops: at the surface, or at the foot of the bar's controls above it. */
function surfaceAt({ surface, bar }: Tank, x: number): number {
    return bar && x >= bar.left && x <= bar.right ? Math.max(surface, bar.bottom) : surface;
}

/** Moves a bubble up, swaying; false once it has popped and gone. */
function moveBubble(world: World, bubble: Bubble): boolean {
    if (bubble.popping !== undefined) {
        bubble.popping -= STEP;
        return bubble.popping > 0;
    }
    bubble.life += STEP;
    bubble.y -= bubble.rise * (1 + bubble.life * 0.08) * STEP;
    bubble.x += Math.sin(bubble.life * 3 + bubble.phase) * 24 * STEP;
    const surface = surfaceAt(world.tank, bubble.x);
    if (bubble.y <= surface) {
        bubble.glyph = bubble.looks.at(-1)!;
        bubble.popping = POP_TIME;
    } else bubble.glyph = bubble.looks[bubbleStage((bubble.from - bubble.y) / (bubble.from - surface))]!;
    return true;
}

/** Where in its bob a fish is at `t`, from -1 (top) to 1 (bottom): its path's wave, and a quicker one under it. */
function sway(fish: Pick<Swimmer, 'phase' | 'personality'>, t: number): number {
    const { rate, wobble, kick } = fish.personality.swim.path;
    const at = t * rate + fish.phase;
    return (1 - wobble) * Math.sin(at) + wobble * Math.sin(kick * at + fish.phase);
}

/** How much of its bob a fish swims through, going this share of its speed: a little of it at rest. */
function bobReach(going: number): number {
    return HELD_BOB + (1 - HELD_BOB) * going;
}

/** Where a fish is up and down at `t`: held, its bob shrinks about where it was caught, and grows back as it swims
 * off; a hop lifts it, less as it brakes, so a fish held mid-hop stays under a mouse kept still; a dive has it above
 * its line still, less and less (launch.ts), and a fall above that, faster and faster; a way out up or down takes it
 * away from its line, faster and faster. */
function bobbed(
    fish: Pick<Swimmer, 'line' | 'bob' | 'phase' | 'going' | 'rest' | 'lift' | 'personality' | 'dive' | 'exit'>,
    t: number
): number {
    const reach = bobReach(fish.going);
    const { dive, exit } = fish;
    const falling = dive?.fall ? dive.fall.height * (1 - (dive.fall.time / dive.fall.took) ** 2) : 0;
    // A way out up or down is a dive or a rise run backwards: slow from its line, faster and faster away
    const going = exit && exit.way !== 'side' ? exit.height * diveAt(1 - exit.time / exit.took).drop : 0;
    const above = (dive ? dive.height * diveAt(dive.time / dive.took).drop + falling : 0) + going;
    return fish.line + fish.bob * (sway(fish, t) * reach + fish.rest * (1 - reach)) - fish.lift * reach - above;
}

/** Seconds a stride of a gait lasts: drawn for strokes and rests, for good at a steady gait. */
function strideTime(random: Random, gait: Gait, kind: Stride): number {
    if (gait === 'steady') return Infinity;
    const [low, high] =
        kind === 'go' ? STRIDES[gait].go : gait === 'strokes' ? STRIDES.strokes.glide : STRIDES.rests.rest;
    return between(random, low, high);
}

/** Seconds to a fish's next move: half to one and a half times its wait. */
function moveWait(random: Random, every: number): number {
    return every * between(random, 0.5, 1.5);
}

/** A fish's shape, for its turns: how far a U may rise or sink, its line's bob and a hop's lift kept in the tank. */
function shapeOf(tank: Tank, fish: Swimmer): TurnShape {
    return {
        count: fish.count,
        advance: fish.width / fish.count,
        size: fish.height,
        room: { up: fish.line - fish.bob - fish.lift - tank.top, down: tank.bottom - fish.line - fish.bob }
    };
}

/** Where a fish's left edge is once `turn` ends, from where it is: its head where the turn puts it, facing round. */
function landing(fish: Swimmer, turn: Turn): number {
    const head = fish.width - turn.advance + turn.end.dx;
    return fish.facing === 'right' ? fish.x + head : fish.x - head;
}

/** Draws a turn in the fish's style and starts it, `free` pixels left before the wall ahead. A turn of its own accord
 * (`anywhere` false, in open water) starts only if it ends in the tank. At a wall, a turn that would cross one (it
 * reaches further ahead, or ends further behind, than the tank lets it: caught by a wall, or a tank too narrow) is a
 * snap instead, in place. */
function startTurn(world: World, fish: Swimmer, anywhere: boolean, free: number): void {
    const { tank } = world;
    const draw = (style: TurnStyle) => drawTurn(style, world.random, shapeOf(tank, fish));
    const inTank = (turn: Turn) => {
        const x = landing(fish, turn);
        return x >= tank.left && x <= tank.left + room(tank, fish.width);
    };
    let turn = draw(fish.reach > free ? 'snap' : fish.personality.turn);
    if (!inTank(turn)) {
        if (!anywhere) return;
        turn = draw('snap');
    }
    fish.turn = turn;
    fish.turning = 0;
}

/** Gives up a fish's turn where it is: the fish its straight line again, its way unchanged, as fast as it went. */
function dropTurn(fish: Swimmer): void {
    fish.turn = undefined;
    fish.turning = 0;
}

/** Ends a fish's turn where it ends: its head where the turn put it, on the line the turn ends on, facing round, at
 * rest. */
function endTurn(world: World, fish: Swimmer): void {
    const { tank } = world;
    if (!fish.turn) return;
    fish.x = clamp(landing(fish, fish.turn), tank.left, tank.left + room(tank, fish.width));
    fish.lane = laneAt(tank, fish.line + fish.turn.end.dy, fish.bob);
    fish.line = lineOf(tank, fish.lane, fish.bob);
    fish.roam = undefined;
    fish.facing = fish.facing === 'right' ? 'left' : 'right';
    dropTurn(fish);
    fish.going = 0;
    fish.y = bobbed(fish, world.t);
}

/** Where a fish's characters are drawn, in pixels from the tank's top left corner: its line as it cruises, the box
 * its turn spreads them over while it turns, so the card keeps clear of them all. */
export function lineBox(fish: Swimmer): Box {
    const { turn } = fish;
    if (!turn) return { left: fish.x, top: fish.y, width: fish.width, height: fish.height };
    const way = fish.facing === 'right' ? 1 : -1;
    const head = fish.facing === 'right' ? fish.x + fish.width - turn.advance : fish.x;
    const lefts: number[] = [];
    const rights: number[] = [];
    const tops: number[] = [];
    const bottoms: number[] = [];
    for (let fromHead = 0; fromHead < turn.count; fromHead++) {
        const pose = poseOf(turn, fromHead, fish.turning);
        // Each character grows or shrinks about its middle
        const middle = head + way * (pose.dx - fromHead * turn.advance) + turn.advance / 2;
        const centre = fish.y + pose.dy + fish.height / 2;
        const across = (Math.abs(pose.scaleX) * turn.advance) / 2;
        const up = (Math.abs(pose.scaleY) * fish.height) / 2;
        lefts.push(middle - across);
        rights.push(middle + across);
        tops.push(centre - up);
        bottoms.push(centre + up);
    }
    const left = Math.min(...lefts);
    const top = Math.min(...tops);
    return { left, top, width: Math.max(...rights) - left, height: Math.max(...bottoms) - top };
}

/** Ends every turn and every dive, fall or rise under way at once, brings in a fish still past a wall, at the wall,
 * and levels every fish: for a tank held still, where no frame would finish them and every line is straight. */
export function settleWorld(world: World): void {
    const { tank } = world;
    for (const fish of world.fish) {
        endTurn(world, fish);
        fish.dive = undefined;
        fish.x = clamp(fish.x, tank.left, tank.left + room(tank, fish.width));
        fish.y = bobbed(fish, world.t);
        fish.pitch = 0;
    }
}

/** Moves a fish's gait on: a stride over, the next is drawn, a burst after a glide, a rest after going, and back. */
function stride(world: World, fish: Swimmer): void {
    const { gait } = fish.personality.swim;
    fish.stride.left -= STEP;
    if (fish.stride.left > 0) return;
    const kind: Stride = fish.stride.kind !== 'go' ? 'go' : gait === 'strokes' ? 'glide' : 'rest';
    fish.stride = { kind, left: strideTime(world.random, gait, kind) };
}

/** A fish darting off, from a tap or a sprint, goes at once: a pause ends, its gait starts a stroke anew, at full
 * drive, so the dash is not muted by a glide or a rest. */
function rouse(random: Random, fish: Swimmer): void {
    if (fish.move?.kind === 'pause') fish.move = undefined;
    fish.stride = { kind: 'go', left: strideTime(random, fish.personality.swim.gait, 'go') };
    fish.drive = Math.max(fish.drive, STRIDES.go);
}

/** The share of its speed a fish's gait and moves ask for now: its all going for a crumb or on its way out, none in a
 * pause. */
function driveFor(fish: Swimmer): number {
    if (fish.meal !== undefined || fish.exit) return STRIDES.go;
    if (fish.move?.kind === 'pause') return 0;
    const { gait, strides } = fish.personality.swim;
    if (fish.stride.kind === 'go') return gait === 'strokes' ? strides.burst : STRIDES.go;
    return fish.stride.kind === 'glide' ? strides.glide : STRIDES.rest;
}

/** How a fish's mood takes its pace now: up or down by up to its swing, over its two slow cycles. */
function moodOf(fish: Swimmer, t: number): number {
    const { swing, periods } = fish.personality.swim.mood;
    const cycle = (at: 0 | 1) => Math.sin((2 * Math.PI * t) / periods[at] + fish.moods[at]);
    return 1 + swing * (0.6 * cycle(0) + 0.4 * cycle(1));
}

/** A roamer, now and then, goes to another height about the one it likes, easing in and out, as fast as it climbs.
 * A fish back from a crumb eases back to its lane the same way. */
function roam(world: World, fish: Swimmer): void {
    const { path } = fish.personality.swim;
    // Any fish eases back to its lane after crumbs, till it is there, a turn's end on the way or not; a roamer alone
    // goes on to others
    if (!fish.roam && fish.home !== undefined) {
        const took = Math.max(Math.abs(fish.home - fish.lane) / HOME_CLIMB, 1);
        fish.roam = { from: fish.lane, to: fish.home, time: 0, took };
    }
    if (!fish.roam) {
        if (path.style !== 'roams') return;
        fish.nextRoam -= STEP;
        if (fish.nextRoam > 0) return;
        fish.nextRoam = between(world.random, ...ROAM_WAIT);
        const to = clamp(path.height + between(world.random, -AROUND, AROUND), 0, 1);
        fish.roam = { from: fish.lane, to, time: 0, took: Math.max(Math.abs(to - fish.lane) / path.climb, 1) };
    }
    const { from, to, took } = fish.roam;
    fish.roam.time += STEP;
    const done = Math.min(fish.roam.time / took, 1);
    fish.lane = from + (to - from) * done * done * (3 - 2 * done);
    fish.line = lineOf(world.tank, fish.lane, fish.bob);
    if (done < 1) return;
    fish.roam = undefined;
    if (to === fish.home) fish.home = undefined;
}

/** A move under way goes on to its end; a fish free to (`may`) makes its next one when its wait is out: a sprint, a
 * pause, a hop if there is room above it, a few bubbles if it blows any. */
function moveOn(world: World, fish: Swimmer, may: boolean): void {
    const { random } = world;
    if (fish.move) {
        fish.move.left = Math.max(fish.move.left - STEP, 0);
        if (fish.move.kind === 'hop')
            fish.lift = fish.move.height * Math.sin(Math.PI * (1 - fish.move.left / fish.move.took));
        if (fish.move.left === 0) {
            fish.move = undefined;
            fish.lift = 0;
        }
        return;
    }
    if (!may) return;
    fish.nextMove -= STEP;
    if (fish.nextMove > 0) return;
    const { kinds, every } = fish.personality.swim.moves;
    fish.nextMove = moveWait(random, every);
    // Far fish blow none: their bubbles would cross the planes in front of them, so they make their other move
    const kind: Move | undefined = drawOne(
        random,
        kinds.filter((move) => move !== 'bubbles' || fish.depth > 0)
    );
    if (kind === 'sprint') {
        fish.dash = between(random, ...MOVING.sprint);
        rouse(random, fish);
    }
    if (kind === 'pause') {
        const took = between(random, ...MOVING.pause);
        fish.move = { kind, left: took, took, height: 0 };
    }
    if (kind === 'hop') {
        const height = between(random, ...MOVING.hop.height) * fish.height;
        if (fish.line - fish.bob - height >= world.tank.top)
            fish.move = { kind, left: MOVING.hop.time, took: MOVING.hop.time, height };
    }
    if (kind === 'bubbles') {
        const head = fish.facing === 'right' ? fish.x + fish.width : fish.x - 8;
        const count = Math.round(between(random, ...MOVING.bubbles.count));
        for (let k = 0, y = fish.y - 2; k < count; k++, y -= between(random, ...MOVING.bubbles.apart))
            blow(world, head, y, fish.marked, world.random);
    }
}

/** Tilts a fish's nose up as it climbs (`rising`, pixels a second), down as it dives, as far and as quick as it does;
 * level again while it is held or turns. */
function pitch(fish: Swimmer, rising: number, level: boolean): void {
    const { gain, most, ease } = fish.personality.swim.tilt;
    const aim = level ? 0 : clamp(rising * gain, -most, most);
    fish.pitch += (aim - fish.pitch) * Math.min(STEP * ease, 1);
}

function swim(world: World, fish: Swimmer): void {
    const { tank } = world;
    // Hungry again in its own time; a gulp, and the slow swim of a fish full, wear off
    fish.hunger = Math.min(fish.hunger + STEP / fish.personality.appetite.regrow, 1);
    fish.gulp = Math.max(fish.gulp - STEP, 0);
    fish.sated = Math.max(fish.sated - STEP, 0);
    // The crumb it goes for: no other move, no roaming, its line after the crumb, at its best pace once it faces it
    const meal = fish.meal === undefined ? undefined : world.crumbs.find(({ id }) => id === fish.meal);
    // Held, it brakes and floats where it stopped, a turn under way paused; let go, it speeds up again
    const held = fish.id === world.held;
    fish.going = held
        ? Math.max(fish.going - STEP / BRAKE_TIME, 0)
        : Math.min(fish.going + STEP / fish.personality.swim.habits.start, 1);
    if (fish.going === 1) fish.rest = sway(fish, world.t);
    // Free, it goes its own way: its gait, its roaming, a move now and then; a move under way ends anyhow. A roam waits
    // for a move to end, so a hop stays below the top it was measured against. A dive goes its own way down to its
    // line, paused while it is held, as a turn is; falling from the sky, it dives once it splashes in
    const { dive, exit } = fish;
    if (dive?.fall && !held) dive.fall.time = Math.min(dive.fall.time + STEP, dive.fall.took);
    else if (dive && !held) dive.time = Math.min(dive.time + STEP, dive.took);
    // On its way out, it goes that way and no other; up or down, as the fade takes it (school.ts)
    const side = exit?.way === 'side' ? exit : undefined;
    const vertical = exit?.way === 'side' ? undefined : exit;
    if (vertical) vertical.time = Math.min(vertical.time + STEP, vertical.took);
    const loose = !held && !fish.turn && !dive && !exit;
    // One past a wall swims in, never further out; once in, the walls hold it. It roams once in
    const coming = pastWall(tank, fish);
    if (loose) stride(world, fish);
    if (loose && !fish.move && !coming && !meal) roam(world, fish);
    moveOn(world, fish, loose && fish.dash === 0 && !meal);
    fish.drive += (driveFor(fish) - fish.drive) * Math.min(STEP * fish.personality.swim.strides.ease, 1);
    let pace = fish.going * fish.drive * moodOf(fish, world.t);
    if (fish.turn) {
        if (!held) fish.turning += STEP;
        pace *= Math.max(1 - fish.turning / COAST, 0);
    }
    if (fish.dash > 0) {
        pace *= 1 + (DASH_BOOST * fish.personality.swim.habits.dash * fish.dash) / DASH_TIME;
        fish.dash = Math.max(fish.dash - STEP, 0);
    }
    if (meal && !fish.turn) pace *= fish.personality.appetite.rush;
    if (side && !fish.turn) pace *= EXIT_RUSH;
    pace *= 1 - (SATED_SLOW * fish.sated) / SATED_TIME;
    fish.pace = pace;
    fish.beat += fish.personality.swim.beat * (HELD_BEAT + (1 - HELD_BEAT) * Math.min(pace, MOST_BEAT)) * STEP;
    const heading = fish.facing === 'right' ? 1 : -1;
    const travel = room(tank, fish.width);
    // On its way out past a wall, no wall holds it
    const swum = fish.x + heading * fish.speed * pace * STEP;
    fish.x = side ? swum : clamp(swum, Math.min(tank.left, fish.x), Math.max(tank.left + travel, fish.x));
    if (meal) towardCrumb(world, fish, meal);
    const before = fish.y;
    fish.y = bobbed(fish, world.t);
    // Diving, its nose points down as steep as it falls, and comes up level with its line
    if (dive) fish.pitch = -dive.nose * diveAt(dive.time / dive.took).nose;
    else if (vertical) fish.pitch = -vertical.nose * diveAt(1 - vertical.time / vertical.took).nose;
    else pitch(fish, (before - fish.y) / STEP, !loose);
    if (dive?.fall && dive.fall.time === dive.fall.took) {
        splash(world, fish, dive.fall.bubbles);
        delete dive.fall;
    }
    if (dive && dive.time === dive.took) fish.dive = undefined;
    // Far fish blow none: their bubbles would cross the planes in front of them
    if (fish.depth > 0) {
        fish.nextBubble -= STEP;
        if (fish.nextBubble <= 0) {
            fish.nextBubble = bubbleWait(fish.marked, world.random);
            blow(world, heading > 0 ? fish.x + fish.width : fish.x - 8, fish.y - 2, fish.marked, world.random);
        }
    }
    if (fish.turn && fish.turning >= fish.turn.seconds) endTurn(world, fish);
    else if (side) {
        // On its way out past a wall, facing away from it: it turns round, wherever it is
        if (!fish.turn && fish.facing !== side.toward) {
            const space = heading > 0 ? tank.left + travel - fish.x : fish.x - tank.left;
            startTurn(world, fish, true, space);
        }
    } else if (!fish.turn && !held && !dive && !coming) {
        // At a wall, as far before it as it coasts on (a dash too) and its turn may reach ahead; in a tank too narrow
        // for that, a quarter of the way, so a fish turned at one wall is not at the other at once. None while it dives
        // or comes in past a wall; one going up or down as it leaves turns at a wall too, never pressed against it
        const space = heading > 0 ? tank.left + travel - fish.x : fish.x - tank.left;
        const coast = (fish.speed * pace * COAST) / 2;
        const ahead = Math.min(coast + fish.reach, travel / 4);
        // Room left once it coasted, one step's swim allowed: the zone above is entered within a step
        const free = space - coast + fish.speed * pace * STEP;
        // Going for a crumb, it turns round only to face it, and swims on to the wall if it is there
        if (meal) {
            if (crumbBehind(fish, meal)) startTurn(world, fish, true, free);
        } else if (space <= ahead) startTurn(world, fish, true, free);
        else if (world.random() < STEP / fish.personality.swim.habits.wander) startTurn(world, fish, false, free);
    }
}

/** Where a fish's mouth is: the middle of its head's character's edge. */
function mouthOf(fish: Swimmer): { x: number; y: number } {
    return { x: fish.facing === 'right' ? fish.x + fish.width : fish.x, y: fish.y + fish.height / 2 };
}

/** A fish's head as feeding.ts sees it: its front half and a character ahead, its mouth's height. */
function headOf(fish: Swimmer): Head {
    const middle = fish.x + fish.width / 2;
    const character = fish.width / fish.count;
    const y = fish.y + fish.height / 2;
    return fish.facing === 'right'
        ? { left: middle, right: fish.x + fish.width + character, y, height: fish.height }
        : { left: fish.x - character, right: middle, y, height: fish.height };
}

/** Whether a crumb is behind a fish's middle: it must turn round to take it. */
function crumbBehind(fish: Swimmer, crumb: Crumb): boolean {
    const middle = fish.x + fish.width / 2;
    return fish.facing === 'right' ? crumb.x < middle : crumb.x > middle;
}

/** A fish going for a crumb moves its line toward it, CHASE_CLIMB pixels a second at most, its bob kept: its mouth
 * comes level with the crumb, within the tank's lanes. */
function towardCrumb(world: World, fish: Swimmer, crumb: Crumb): void {
    const { tank } = world;
    const target = crumb.y - fish.height / 2 - (fish.y - fish.line);
    const climb = CHASE_CLIMB * STEP;
    fish.roam = undefined;
    fish.lane = laneAt(tank, fish.line + clamp(target - fish.line, -climb, climb), fish.bob);
    fish.line = lineOf(tank, fish.lane, fish.bob);
}

/** How a fish swapped out leaves the tank (exits.ts): it fades where it swims; or it swims out past the wall nearer to
 * it, `beyond` pixels further, where nothing of it shows; or it goes up to the surface or down to the floor as it fades,
 * in `took` seconds, its nose up or down as far as `nose` degrees. */
export type Exit =
    { way: 'fade' } | { way: 'side'; beyond: number } | { way: 'up' | 'down'; took: number; nose: number };

/** The wall nearer to a fish, and how far it swims to be out past it, `beyond` pixels further, in pixels. */
function nearerWall(tank: Tank, fish: Pick<Swimmer, 'x' | 'width'>, beyond: number) {
    const left = fish.x + fish.width - tank.left + beyond;
    const right = tank.right + beyond - fish.x;
    return left <= right ? { toward: 'left' as const, far: left } : { toward: 'right' as const, far: right };
}

/** Seconds a fish would take to swim out past the wall nearer to it, `beyond` pixels further, at its way out's pace. */
export function sideTime(tank: Tank, fish: Pick<Swimmer, 'x' | 'width' | 'speed'>, beyond: number): number {
    return nearerWall(tank, fish, beyond).far / (fish.speed * EXIT_RUSH);
}

/** This fish leaves the tank its way (Exit), swapped out: a crumb it went for is left, and a startled dash too; a turn
 * under way ends in its time. Past a wall, it heads for the wall nearer to it, turning round first if it faces away (in
 * swim); up or down, it goes from where its line is now, under the surface or to the floor. Fading where it swims, it
 * swims on as ever. */
export function leaveBy(world: World, fish: Swimmer, exit: Exit): void {
    const { tank } = world;
    if (exit.way === 'fade') return;
    fish.meal = undefined;
    fish.home = undefined;
    fish.dash = 0;
    fish.roam = undefined;
    if (exit.way === 'side') {
        const { toward } = nearerWall(tank, fish, exit.beyond);
        fish.exit = { way: 'side', toward, beyond: exit.beyond };
        // Still coming in past that wall, out of sight: it turns back at once, as no one sees it turn
        if (pastWall(tank, fish)) {
            dropTurn(fish);
            fish.facing = toward;
        }
        return;
    }
    // From its line, not from where a dive or a rise still under way has it
    const level = bobbed({ ...fish, dive: undefined }, world.t);
    const height = heightTo(tank, fish.height, level, exit.way);
    fish.exit = { way: exit.way, height, nose: exit.way === 'up' ? -exit.nose : exit.nose, time: 0, took: exit.took };
}

/** Whether a fish leaving past a wall is out: past it as far as its way out said, nothing of it in sight. */
export function isOut(world: World, fish: Swimmer): boolean {
    const { exit } = fish;
    if (exit?.way !== 'side') return false;
    return fish.x + fish.width < world.tank.left - exit.beyond || fish.x > world.tank.right + exit.beyond;
}

/** Takes a fish out of the world (swapped for another): the lane it held is free again. */
export function removeFish(world: World, id: string): void {
    world.fish = world.fish.filter((fish) => fish.id !== id);
    release(world, id);
}

/** The tank changed size (a resized window, a turned phone): every fish keeps its place relative to the walls. */
export function resize(world: World, tank: Tank): void {
    const before = world.tank;
    world.tank = tank;
    for (const fish of world.fish) {
        fish.reach = aheadOf(fish.personality.turn, shapeOf(tank, fish));
        // A turn drawn for the fish's old size would put its characters apart or on top of each other: dropped
        if (fish.turn && (fish.turn.advance !== fish.width / fish.count || fish.turn.size !== fish.height))
            dropTurn(fish);
        const travel = room(before, fish.width);
        const across = travel > 0 ? clamp((fish.x - before.left) / travel, 0, 1) : 0;
        // One still past a wall stays as far out
        const out = fish.x - clamp(fish.x, before.left, before.left + travel);
        fish.x = tank.left + across * room(tank, fish.width) + out;
        fish.line = lineOf(tank, fish.lane, fish.bob);
        fish.y = bobbed(fish, world.t);
    }
    // Crumbs on the sand stay on it, as it is drawn now
    for (const crumb of world.crumbs) if (crumb.rested !== undefined) crumb.y = restAt(tank, crumb.x);
}

/** The visitor looks at this fish: it brakes to a stop, and the one held before swims on. A turn under way waits
 * where it is, but for a snap or a scramble: half done, they would look broken, so they end at once. */
export function hold(world: World, id: string): void {
    world.held = id;
    const fish = world.fish.find((swimmer) => swimmer.id === id);
    if (fish?.turn?.style === 'snap' || fish?.turn?.style === 'scramble') endTurn(world, fish);
}

/** The visitor looks away from this fish. A fish that is not the held one changes nothing. */
export function release(world: World, id: string): void {
    if (world.held === id) world.held = undefined;
}

/** A ring on the water, where the pointer passed: light only. */
export function ripple(world: World, x: number, y: number): void {
    world.ripples.push({ x, y, t0: world.t });
    if (world.ripples.length > MAX_RIPPLES) world.ripples.shift();
}

/** A tap on the water: a ring, and the fish close by dart away from it, a turn under way given up, facing away at once.
 * The held fish is not startled, nor one on its way out, nor one past a wall, out of sight: it comes in all the same. */
export function tap(world: World, x: number, y: number): void {
    ripple(world, x, y);
    for (const fish of world.fish) {
        const middle = fish.x + fish.width / 2;
        if (
            fish.id === world.held ||
            fish.exit ||
            pastWall(world.tank, fish) ||
            Math.hypot(middle - x, fish.y - y) > STARTLE_RADIUS
        )
            continue;
        const away = middle < x ? 'left' : 'right';
        dropTurn(fish);
        fish.facing = away;
        fish.dash = DASH_TIME;
        rouse(world.random, fish);
    }
}

/** Where a crumb at this x rests: on the sand's top, or a little under the fish's lowest line without it. */
function restAt({ sand, bottom }: Tank, x: number): number {
    if (!sand || sand.tops.length === 0) return bottom + UNDER_FISH;
    const at = clamp(Math.floor((x - sand.left) / sand.step), 0, sand.tops.length - 1);
    return sand.tops[at]!;
}

/** Whether a fish may go for a crumb, or keep going: on a plane that reaches the crumbs, not looked at, in the water
 * and in sight, staying. The far ones are too far behind: crumbs fall in front, with the bubbles. */
function mayEat(world: World, fish: Swimmer): boolean {
    return fish.depth > 0 && fish.id !== world.held && !fish.dive && !fish.exit && !pastWall(world.tank, fish);
}

/** A fish as feeding.ts sees it: its mouth, how soon and how far it sees a crumb, and the heights its mouth reaches. */
function eaterOf(world: World, fish: Swimmer): Eater {
    const { notice, sight } = fish.personality.appetite;
    const half = fish.height / 2;
    return {
        mouth: mouthOf(fish),
        notice,
        sight,
        reach: { top: world.tank.top + half, bottom: world.tank.bottom + half }
    };
}

/** A fish takes the crumb at its mouth: its mouth opens and shuts on it, a bubble comes out, and its hunger goes down
 * a bite; full, it swims slower a while. */
function eat(world: World, fish: Swimmer): void {
    fish.hunger = Math.max(fish.hunger - 1 / fish.personality.appetite.bites, 0);
    fish.gulp = GULP_TIME;
    if (fish.hunger < FULL) fish.sated = SATED_TIME;
    fish.meal = undefined;
    const mouth = mouthOf(fish);
    blow(world, mouth.x, mouth.y - fish.height / 2, fish.marked, world.random);
}

/** A fish goes for a crumb: a move under way ends, and the lane it swam in is kept to go back to, or the one it was
 * going back to already. */
function startChase(fish: Swimmer, crumb: Crumb): void {
    fish.meal = crumb.id;
    fish.home ??= fish.roam ? fish.roam.to : fish.lane;
    fish.roam = undefined;
    fish.move = undefined;
    fish.lift = 0;
}

/** The fish and the crumbs, each step. One with its crumb at its mouth eats it; one whose crumb is gone, on the sand
 * or sunk out of its reach gives it up, and goes back to its lane (roam). Then each hungry fish that is free looks for
 * the nearest crumb it sees, which fewer than CHASERS seek. */
function feed(world: World): void {
    const eaten = new Set<number>();
    const chasers = new Map<number, number>();
    for (const fish of world.fish) {
        if (fish.meal === undefined) continue;
        const crumb = world.crumbs.find(({ id }) => id === fish.meal);
        // Gone, on the sand, sunk out of its reach, or the fish no longer free to: given up
        if (!crumb || eaten.has(crumb.id) || !inWater(crumb) || !mayEat(world, fish)) {
            fish.meal = undefined;
            continue;
        }
        // Not as it turns round: its characters are spread
        if (!fish.turn && atMouth(headOf(fish), crumb)) {
            eaten.add(crumb.id);
            eat(world, fish);
            continue;
        }
        if (!reaches(eaterOf(world, fish), crumb)) {
            fish.meal = undefined;
            continue;
        }
        chasers.set(crumb.id, (chasers.get(crumb.id) ?? 0) + 1);
    }
    if (eaten.size > 0) world.crumbs = world.crumbs.filter(({ id }) => !eaten.has(id));
    for (const fish of world.fish) {
        // A gulp ends before the next crumb
        const free = fish.meal === undefined && fish.gulp === 0 && mayEat(world, fish);
        if (!free || fish.hunger < fish.personality.appetite.want) continue;
        const crumb = mealFor(eaterOf(world, fish), world.crumbs, chasers);
        if (!crumb) continue;
        startChase(fish, crumb);
        chasers.set(crumb.id, (chasers.get(crumb.id) ?? 0) + 1);
        world.pinches.find(({ id }) => id === crumb.pinch)?.sought.add(fish.id);
    }
}

/** Whether the water holds MAX_CRUMBS crumbs: a pinch drops none till some are eaten or fade. */
export function full(world: World): boolean {
    return world.crumbs.length >= MAX_CRUMBS;
}

/** The visitor drops a pinch of crumbs at `x` across: they fall in at the surface there, a ring on the water, and
 * trickle down; as many as there is room for under MAX_CRUMBS. Returns how many fell: none in a full tank. */
export function scatter(world: World, x: number): number {
    if (full(world)) return 0;
    const { tank } = world;
    const across = clamp(x, tank.left, tank.right);
    const top = surfaceAt(tank, across);
    ripple(world, across, top);
    const pinch = world.pinchId++;
    const space = MAX_CRUMBS - world.crumbs.length;
    const crumbs = drawPinch(world.random, { x: across, top }, pinch, world.crumbId, space);
    world.crumbId += crumbs.length;
    world.crumbs = [...world.crumbs, ...crumbs];
    world.pinches.push({ id: pinch, t0: world.t, sought: new Set() });
    return crumbs.length;
}

/** The pinches fallen in NEWS_AFTER seconds ago or more, each with how many fish went for its crumbs; told once. */
export function pinchNews(world: World): { fish: number }[] {
    const due = world.pinches.filter(({ t0 }) => world.t - t0 >= NEWS_AFTER);
    if (due.length === 0) return [];
    world.pinches = world.pinches.filter(({ t0 }) => world.t - t0 < NEWS_AFTER);
    return due.map(({ sought }) => ({ fish: sought.size }));
}

function step(world: World): void {
    world.t += STEP;
    feed(world);
    for (const fish of world.fish) swim(world, fish);
    const walls = { left: world.tank.left, right: world.tank.right };
    world.crumbs = world.crumbs.filter((crumb) => moveCrumb(crumb, STEP, walls, (x) => restAt(world.tank, x)));
    for (const vent of world.vents) {
        vent.next -= STEP;
        if (vent.next > 0) continue;
        vent.next = vent.every * (0.5 + world.ventRandom());
        const burst = 1 + drawUpTo(world.ventRandom, 3);
        for (let k = 0, y = vent.y; k < burst; k++, y -= between(world.ventRandom, 10, 20))
            blow(world, vent.x + world.ventRandom() * 6, y, false, world.ventRandom);
    }
    world.bubbles = world.bubbles.filter((bubble) => moveBubble(world, bubble));
    world.ripples = world.ripples.filter((ring) => world.t - ring.t0 < RIPPLE_LIFE);
}

/**
 * Moves the world on by `seconds` of the page's time, in whole steps; the rest waits for the next call. A gap longer
 * than MAX_GAP (a tab in the background, a debugger) moves it MAX_GAP only: the fish pick up where they were.
 */
export function advance(world: World, seconds: number): void {
    // A frame time that is no time (NaN on a first frame, a clock that stepped back) would stop the world for good
    if (!(seconds > 0)) return;
    world.pending = Math.min(world.pending + seconds, MAX_GAP);
    while (world.pending >= STEP) {
        step(world);
        world.pending -= STEP;
    }
}
