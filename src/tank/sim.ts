// The tank's world, apart from the page (docs/adr/0018-tank-engine.md): plain data and functions, no DOM, so a test
// runs it in Node. Every length is a CSS pixel of the tank; the renderer measures, the world only moves things.
import { GLYPHS, glyph } from './glyphs.ts';
import { personalityOf } from './personality.ts';
import type { Personality } from './personality.ts';
import { aheadOf, drawTurn, poseOf } from './turns.ts';
import type { Turn, TurnShape, TurnStyle } from './turns.ts';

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
    /** Its ways, read from its id: how it turns round. */
    personality: Personality;
    /** How far its own turn may reach ahead of its head, in pixels (`aheadOf`, turns.ts): measured with its size. */
    reach: number;
    depth: Depth;
    /** Pixels per second at cruise. */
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
}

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
    /** Time received but not simulated yet: less than one step. */
    pending: number;
}

/** One step of the world, in seconds: as often as most screens draw. */
export const STEP = 1 / 60;
/** The longest gap between two frames the world plays, in seconds. */
const MAX_GAP = 0.25;
// The cruise speed of each plane, against the middle one
const DEPTH_SPEED = [0.55, 0.85, 1.15] as const;
/** Seconds a fish coasts on at the start of a turn, slowing to a stop: the turn itself moves its characters. */
const COAST = 0.35;
/** Seconds a held fish takes to brake from its cruise to a stop, and a fish let go to speed up again. */
const BRAKE_TIME = 0.4;
const START_TIME = 0.6;
/** How much of its bob a held fish keeps, about where it was caught: a float of a few pixels, so a mouse kept still
 * stays on it. */
const HELD_BOB = 0.2;
/** How often a fish turns round with no wall ahead: once in this many seconds, on average. */
const WANDER = 40;
/** Radians per second of the bob. */
const BOB_RATE = 0.45;
/** Radians per second of the body's wave at cruise: a beat in about 0.9 seconds. A held fish keeps beating gently, at
 * this share of it; one darting off beats faster, its pace counted up to this many times its cruise. */
export const BEAT_RATE = 7;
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
 * seconds, at up to 1 + DASH_BOOST times their speed. */
const STARTLE_RADIUS = 140;
const DASH_TIME = 1.5;
const DASH_BOOST = 2.5;
/** How many places across a new fish tries, at most, to start clear of the others. */
const PLACES = 12;

/** mulberry32: a seeded generator of numbers from 0 to 1, so one seed gives one path. */
export function seeded(seed: number): () => number {
    let state = seed | 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let n = Math.imul(state ^ (state >>> 15), 1 | state);
        n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
        return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
}

/** A source of numbers from 0 to 1, as Math.random or a seeded sequence. */
export type Random = () => number;

/** A number from `low` to `high`, drawn. */
export function between(random: () => number, low: number, high: number): number {
    return low + random() * (high - low);
}

/** A whole number from 0 to `max`, drawn with `random`: an index, or a hue. */
export function drawUpTo(random: () => number, max: number): number {
    return Math.floor(random() * (max + 1));
}

/** One entry of a list, drawn with `random` (below 1, as `Math.random`): none from an empty one. */
export function drawOne<T>(random: () => number, list: readonly [T, ...T[]]): T;
export function drawOne<T>(random: () => number, list: readonly T[]): T | undefined;
export function drawOne<T>(random: () => number, list: readonly T[]): T | undefined {
    return list[drawUpTo(random, list.length - 1)];
}

/** The list in an order drawn with `random`, every order as likely (Fisher-Yates); the list itself unchanged. */
export function shuffled<T>(list: readonly T[], random: () => number): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = drawUpTo(random, i);
        [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
}

/** This value kept between `low` and `high`; `low` when there is no room between them. */
export function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/** How far a fish's left edge may travel: none in a tank narrower than the fish, which then stays at the left wall. */
function room(tank: Tank, width: number): number {
    return Math.max(tank.right - width - tank.left, 0);
}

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
        pending: 0
    };
}

/** Where a fish is let into the water, and the way it faces there. */
export type Launch = Pick<Swimmer, 'x' | 'y' | 'facing'>;

/** A fish joins the world, cruising in the emptiest stretch of water, clear of the others; or, `from` a point it was
 * let go at (the maker's preview), there, at rest, the way it faced, on the lane nearest that height. */
export function addFish(
    world: World,
    fish: { id: string; width: number; height: number; count: number; depth: Depth; marked?: boolean },
    from?: Launch
): Swimmer {
    const { tank, random } = world;
    const marked = fish.marked ?? false;
    const bob = between(random, 4, 14);
    const lane = from ? laneAt(tank, from.y, bob) : emptiestLane(world);
    const line = lineOf(tank, lane, bob);
    const phase = between(random, 0, 2 * Math.PI);
    const going = from ? 0 : 1;
    const y = bobbed({ line, bob, phase, going, rest: 0 }, world.t);
    const personality = personalityOf(fish.id);
    const swimmer: Swimmer = {
        ...fish,
        x: from ? clamp(from.x, tank.left, tank.left + room(tank, fish.width)) : clearPlace(world, { ...fish, y }),
        y,
        facing: from?.facing ?? (random() < 0.5 ? 'right' : 'left'),
        speed: between(random, 18, 38) * DEPTH_SPEED[fish.depth],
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
        beat: phase
    };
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

/** The middle of the widest gap between the lanes taken, give or take a tenth of it, so the fish spread out. */
function emptiestLane(world: World): number {
    let start = 0;
    let gap = 0;
    let previous = 0;
    for (const lane of [...world.fish.map((fish) => fish.lane).toSorted((a, b) => a - b), 1]) {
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

/** Lets out a bubble, unless the tank holds enough already. */
function blow(world: World, x: number, y: number, marked: boolean): void {
    if (world.bubbles.length >= (marked ? MAX_BUBBLES : ORDINARY_BUBBLES)) return;
    const looks = bubbleLooks(world.random);
    world.bubbles.push({
        id: world.bubbleId++,
        x,
        y,
        glyph: looks[0]!,
        looks,
        glow: world.random(),
        marked,
        from: y,
        life: 0,
        rise: between(world.random, 34, 52),
        phase: between(world.random, 0, 2 * Math.PI),
        popping: undefined
    });
}

/** The floor's anemones: each lets out a burst of one to four bubbles now and then, the first anywhere in its first
 * wait and a half, so the tank never opens on every anemone at once. */
export function setVents(world: World, spots: readonly { x: number; y: number }[]): void {
    world.vents = spots.map(({ x, y }) => {
        const every = between(world.random, 2.2, 4.2);
        return { x, y, every, next: between(world.random, 0, 1.5 * every) };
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

/** Where in its bob a fish is at `t`, from -1 (top) to 1 (bottom). */
function sway(fish: Pick<Swimmer, 'phase'>, t: number): number {
    return Math.sin(t * BOB_RATE + fish.phase);
}

/** Where a fish is up and down at `t`: held, its bob shrinks about where it was caught, and grows back as it swims
 * off. */
function bobbed(fish: Pick<Swimmer, 'line' | 'bob' | 'phase' | 'going' | 'rest'>, t: number): number {
    const reach = HELD_BOB + (1 - HELD_BOB) * fish.going;
    return fish.line + fish.bob * (sway(fish, t) * reach + fish.rest * (1 - reach));
}

/** A fish's shape, for its turns: how far a U may rise or sink, its line's bob kept in the tank. */
function shapeOf(tank: Tank, fish: Swimmer): TurnShape {
    return {
        count: fish.count,
        advance: fish.width / fish.count,
        size: fish.height,
        room: { up: fish.line - fish.bob - tank.top, down: tank.bottom - fish.line - fish.bob }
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
    fish.facing = fish.facing === 'right' ? 'left' : 'right';
    dropTurn(fish);
    fish.going = 0;
    fish.y = bobbed(fish, world.t);
}

/** Where a fish's characters are drawn, in pixels from the tank's top left corner: its line as it cruises, the box
 * its turn spreads them over while it turns, so the card keeps clear of them all. */
export function lineBox(fish: Swimmer): { left: number; top: number; width: number; height: number } {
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

/** Ends every turn under way at once: for a tank held still, where no frame would finish them. */
export function endTurns(world: World): void {
    for (const fish of world.fish) endTurn(world, fish);
}

function swim(world: World, fish: Swimmer): void {
    const { tank } = world;
    // Held, it brakes and floats where it stopped, a turn under way paused; let go, it speeds up again
    const held = fish.id === world.held;
    fish.going = held ? Math.max(fish.going - STEP / BRAKE_TIME, 0) : Math.min(fish.going + STEP / START_TIME, 1);
    if (fish.going === 1) fish.rest = sway(fish, world.t);
    let pace = fish.going;
    if (fish.turn) {
        if (!held) fish.turning += STEP;
        pace *= Math.max(1 - fish.turning / COAST, 0);
    }
    if (fish.dash > 0) {
        pace *= 1 + (DASH_BOOST * fish.dash) / DASH_TIME;
        fish.dash = Math.max(fish.dash - STEP, 0);
    }
    fish.beat += BEAT_RATE * (HELD_BEAT + (1 - HELD_BEAT) * Math.min(pace, MOST_BEAT)) * STEP;
    const heading = fish.facing === 'right' ? 1 : -1;
    fish.x = clamp(fish.x + heading * fish.speed * pace * STEP, tank.left, tank.left + room(tank, fish.width));
    fish.y = bobbed(fish, world.t);
    // Far fish blow none: their bubbles would cross the planes in front of them
    if (fish.depth > 0) {
        fish.nextBubble -= STEP;
        if (fish.nextBubble <= 0) {
            fish.nextBubble = bubbleWait(fish.marked, world.random);
            blow(world, heading > 0 ? fish.x + fish.width : fish.x - 8, fish.y - 2, fish.marked);
        }
    }
    if (fish.turn && fish.turning >= fish.turn.seconds) endTurn(world, fish);
    else if (!fish.turn && !held) {
        // At a wall, as far before it as it coasts on (a dash too) and its turn may reach ahead; in a tank too narrow
        // for that, a quarter of the way, so a fish turned at one wall is not at the other at once
        const travel = room(tank, fish.width);
        const space = heading > 0 ? tank.left + travel - fish.x : fish.x - tank.left;
        const coast = (fish.speed * pace * COAST) / 2;
        const ahead = Math.min(coast + fish.reach, travel / 4);
        // Room left once it coasted, one step's swim allowed: the zone above is entered within a step
        const free = space - coast + fish.speed * pace * STEP;
        if (space <= ahead) startTurn(world, fish, true, free);
        else if (world.random() < STEP / WANDER) startTurn(world, fish, false, free);
    }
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
        fish.x = tank.left + across * room(tank, fish.width);
        fish.line = lineOf(tank, fish.lane, fish.bob);
        fish.y = bobbed(fish, world.t);
    }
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
 * The held fish is not startled. */
export function tap(world: World, x: number, y: number): void {
    ripple(world, x, y);
    for (const fish of world.fish) {
        const middle = fish.x + fish.width / 2;
        if (fish.id === world.held || Math.hypot(middle - x, fish.y - y) > STARTLE_RADIUS) continue;
        const away = middle < x ? 'left' : 'right';
        dropTurn(fish);
        fish.facing = away;
        fish.dash = DASH_TIME;
    }
}

function step(world: World): void {
    world.t += STEP;
    for (const fish of world.fish) swim(world, fish);
    for (const vent of world.vents) {
        vent.next -= STEP;
        if (vent.next > 0) continue;
        vent.next = vent.every * (0.5 + world.random());
        const burst = 1 + drawUpTo(world.random, 3);
        for (let k = 0, y = vent.y; k < burst; k++, y -= between(world.random, 10, 20))
            blow(world, vent.x + world.random() * 6, y, false);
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
