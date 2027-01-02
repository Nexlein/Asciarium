// A fish joins the world: in the emptiest stretch of water, or let into it from the maker (launch.ts), each way.
import { between, drawCount, within } from '../chance.ts';
import { personalityOf } from '../personality.ts';
import type { Personality } from '../personality.ts';
import { FANFARE, bubbleWait } from './bubbles.ts';
import { mindOf } from './minds.ts';
import { bobReach, bobbed, heightTo, laneAt, lineOf, room, sway } from './place.ts';
import { clamp } from '../geometry.ts';
import { AROUND, moveWait, roamWait, splash, strideTime } from './swim.ts';
import { nextStyle } from './turning.ts';
import type { Depth, Swimmer, Tank, World } from './types.ts';

// The cruise speed of each plane, against the middle one
const DEPTH_SPEED = [0.55, 0.85, 1.15] as const;
/** How many places across a new fish tries, at most, to start clear of the others. */
const PLACES = 12;
/** Where in the widest gap between the lanes taken a new fish starts, a share of the gap: about its middle. */
const IN_GAP = [0.4, 0.6] as const;

/** How fast a fish of these ways cruises on this plane, in pixels a second. */
export function cruiseOf(personality: Personality, depth: Depth): number {
    return personality.swim.speed * DEPTH_SPEED[depth];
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

/** A fish joins the world, cruising in the emptiest stretch of water about the height it likes, clear of the others,
 * facing either way; or let into the water `from` somewhere (Launch), at the lane nearest the height asked for, where
 * its bob has it there now. Its personality is its own (`personalityOf`), unless one is given (a test's). */
export function addFish(
    world: World,
    {
        highest = -Infinity,
        ...fish
    }: {
        id: string;
        width: number;
        height: number;
        count: number;
        head?: number;
        depth: Depth;
        marked?: boolean;
        named?: boolean;
        personality?: Personality;
        /** The owner's fish: the number it is dressed by (cast.ts). */
        dress?: number | undefined;
        /** How high the middle of its line may be at most, in pixels down the tank: clear of the words above. */
        highest?: number | undefined;
    },
    from?: Launch
): Swimmer {
    const { tank, random } = world;
    const marked = fish.marked ?? false;
    const gold = fish.dress !== undefined;
    const fanfare = gold ? drawCount(random, FANFARE) : 0;
    const personality = fish.personality ?? personalityOf(fish);
    const { swim: ways } = personality;
    const bob = ways.path.reach;
    const speed = cruiseOf(personality, fish.depth);
    const highestLane = laneAt(tank, highest - fish.height / 2, bob);
    const drawnLane = from ? 0 : emptiestLane(world, ways.path.height, highestLane);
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
        head: fish.head ?? 1,
        x: from ? launchX(tank, { width: fish.width, speed }, from) : clearPlace(world, { ...fish, y }),
        y,
        facing: from?.facing ?? (random() < 0.5 ? 'right' : 'left'),
        speed,
        personality,
        style: 'snap',
        reach: 0,
        turn: undefined,
        turning: 0,
        lane,
        line,
        bob,
        phase,
        marked,
        gold,
        named: fish.named ?? gold,
        // Its first bubble comes sooner than the next ones
        nextBubble: bubbleWait({ marked, fanfare }, random) / 2,
        fanfare,
        dash: 0,
        going,
        rest: 0,
        // Out of step with the others, as its bob
        beat: phase,
        pace: going,
        stride: { kind: 'go', left: strideTime(random, ways.gait, 'go') },
        drive: 1,
        moods: [between(random, 0, 2 * Math.PI), between(random, 0, 2 * Math.PI)],
        move: { now: undefined, next: moveWait(random, ways.moves.every) },
        lift: 0,
        roam: { now: undefined, next: roamWait(random, personality.swim.path) },
        pitch: dive ? -dive.nose : 0,
        dive,
        exit: undefined,
        eating: { hunger: personality.appetite.start, meal: undefined, gulp: 0, sated: 0 },
        home: undefined,
        came: world.t,
        mind: mindOf(world.mindRandom)
    };
    if (from?.way === 'dive') splash(world, swimmer, from.bubbles);
    nextStyle(world, swimmer);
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
 * so the fish spread out, none over the `highest` lane. */
function emptiestLane(world: World, likes: number, highest: number): number {
    const low = Math.max(likes - AROUND, highest);
    const high = Math.min(Math.max(likes, highest) + AROUND, 1);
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
    return start + gap * within(world.random, IN_GAP);
}
