// What the unit tests of the world share (sim/*.test.ts): a wide tank, a plain fish, and ways to run the world.

import { PLAIN_SWIM } from '../personality.ts';
import type { Appetite, Personality, Temper } from '../personality.ts';
import type { TurnStyle } from '../turns.ts';
import { addFish } from './entering.ts';
import { STEP, laneAt } from './place.ts';
import type { Aim, Depth, Swimmer, Tank, World } from './types.ts';
import { advance, createWorld } from './world.ts';

/** A wide tank: fish swim between 40 and 1400 px across, 120 and 700 px down; bubbles pop at 30 px. */
export const TANK: Tank = { left: 40, right: 1400, top: 120, bottom: 700, surface: 30 };

/** The appetite of the tests' fish: hungry, quick to see a crumb, full after two. */
const PLAIN_APPETITE: Appetite = {
    start: 1,
    want: 0.5,
    notice: 0,
    sight: 400,
    rush: 1.5,
    bites: 2,
    regrow: 100
};

/** The temper of the tests' fish: a loner, curious of nothing, that no other's fright takes and that never tires. */
const PLAIN_TEMPER: Temper = { social: 0, curious: 0, bold: 1, stamina: Infinity };

/** The personality of a fish that swims the plain way, at an even pace, along its line, minding its own business, and
 * turns round in `turn`: for the tests of the world's own ways. */
export function plain(turn: TurnStyle = 'u'): Personality {
    return { turn, swim: PLAIN_SWIM, appetite: PLAIN_APPETITE, temper: PLAIN_TEMPER };
}

/** Along with another, at its side, its place there still, for a long while. */
export const FOLLOW = {
    kind: 'follow',
    beside: 40,
    below: 40,
    lag: 0,
    late: 0,
    sway: { far: 0, rate: 0, phase: 0 },
    climb: 46,
    left: 60
} as const satisfies Omit<Extract<Aim, { kind: 'follow' }>, 'id'>;

/** Runs the world `seconds` long, a frame at a time, calling `check` after each frame. */
export function run(world: World, seconds: number, check: () => void = () => {}): void {
    for (let t = 0; t < seconds; t += STEP) {
        advance(world, STEP);
        check();
    }
}

/** Steps the world one STEP at a time for `seconds`, and gives how far the fish moved across and down at each step. */
export function strokes(
    world: World,
    fish: { x: number; y: number },
    seconds: number
): { across: number; down: number }[] {
    const moves = [];
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
        const { x, y } = fish;
        advance(world, STEP);
        moves.push({ across: Math.abs(fish.x - x), down: Math.abs(fish.y - y) });
    }
    return moves;
}

/** A fish in the middle of the tank, cruising, in a world of its own. */
export function cruising(): { world: World; fish: ReturnType<typeof addFish> } {
    const world = createWorld(1, TANK);
    const fish = addFish(world, { personality: plain(), id: 'a', width: 80, height: 18, count: 8, depth: 1 });
    fish.x = 700;
    return { world, fish };
}

/** A fish that swims the plain way, with the appetite and the temper given over the plain ones: its left edge at `x`,
 * its line's top at `line`. `dress`: the owner's fish. */
export function fishIn(
    world: World,
    {
        id = 'a',
        x = 600,
        line = 400,
        facing = 'right',
        depth = 1,
        appetite = {},
        temper = {},
        ...rest
    }: {
        id?: string;
        x?: number;
        line?: number;
        facing?: Swimmer['facing'];
        depth?: Depth;
        appetite?: Partial<Appetite>;
        temper?: Partial<Temper>;
        marked?: boolean;
        named?: boolean;
        dress?: number;
    } = {}
): Swimmer {
    const personality: Personality = {
        ...plain(),
        appetite: { ...PLAIN_APPETITE, ...appetite },
        temper: { ...PLAIN_TEMPER, ...temper }
    };
    const fish = addFish(world, { id, personality, width: 80, height: 18, count: 8, depth, ...rest });
    fish.x = x;
    fish.facing = facing;
    fish.lane = laneAt(world.tank, line, fish.bob);
    fish.line = line;
    return fish;
}

/** Moves the world on, a step at a time, until `done` or `seconds` have gone by: whether it was. */
export function runUntil(world: World, seconds: number, done: () => boolean): boolean {
    for (let t = 0; t < seconds; t += STEP) {
        advance(world, STEP);
        if (done()) return true;
    }
    return false;
}
