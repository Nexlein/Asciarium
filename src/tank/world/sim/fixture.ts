// What the unit tests of the world share (sim/*.test.ts): a wide tank, a plain fish, and ways to run the world.

import { PLAIN_SWIM } from '../personality.ts';
import type { Appetite, Personality } from '../personality.ts';
import type { TurnStyle } from '../turns.ts';
import { addFish } from './entering.ts';
import { STEP } from './place.ts';
import type { Tank, World } from './types.ts';
import { advance, createWorld } from './world.ts';

/** A wide tank: fish swim between 40 and 1400 px across, 120 and 700 px down; bubbles pop at 30 px. */
export const TANK: Tank = { left: 40, right: 1400, top: 120, bottom: 700, surface: 30 };

/** The appetite of the tests' fish: hungry, quick to see a crumb, full after two. */
export const PLAIN_APPETITE: Appetite = {
    start: 1,
    want: 0.5,
    notice: 0,
    sight: 400,
    rush: 1.5,
    bites: 2,
    regrow: 100
};

/** The personality of a fish that swims the plain way, at an even pace, along its line, and turns round in `turn`:
 * for the tests of the world's own ways. */
export function plain(turn: TurnStyle = 'u'): Personality {
    return { turn, swim: PLAIN_SWIM, appetite: PLAIN_APPETITE };
}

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
