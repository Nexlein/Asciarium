// A fright, and how it goes from fish to fish (docs/adr/0080-the-fish-have-a-mind-of-their-own.md): a tap on the water
// startles the fish close by; each may startle those near it a moment later, less and less, so a flight spreads through
// the tank as a wave and dies down.
import { within } from '../chance.ts';
import type { Random } from '../chance.ts';
import { STEP, farFrom, middleOf, pastWall } from './place.ts';
import { ripple } from './ripples.ts';
import { rouse } from './swim.ts';
import { dropTurn } from './turning.ts';
import type { Swimmer, World } from './types.ts';

/** A tap startles the fish so close to it, in pixels, from the middle of its line, drawn for each tap. */
const STARTLE_RADIUS = [110, 170] as const;
/** How many seconds a fish startled darts off for, drawn each time: longer, it starts faster too (`DASH_BOOST`). */
const DASH_TIME = [1.2, 1.8] as const;
/** How a fright goes on: how far a fish startled is seen, in pixels; how fast the fright runs, in pixels a second; how
 * much of it is left from one fish to the next, and the least that startles; how many seconds a fish startled is
 * shaken, no other's fright taking it. */
const SPREAD = { far: 230, speed: [420, 900], left: [0.65, 0.9], least: 0.3, shaken: [4, 8] } as const;
/** A fish startled with all its might tires so much; shaken still, no more: else a few taps would send them all to
 * rest. */
const TIRING = 0.12;
/** Seconds after a tap before the fish trust the mouse that made it. */
const TRUST = 5;

/** Whether a fright may take this fish: not the one looked at, nor one on its way out, nor one past a wall, out of
 * sight: it comes in all the same. */
function mayStartle(world: World, fish: Swimmer): boolean {
    return fish.id !== world.held && !fish.exit && !pastWall(world.tank, fish);
}

/** This fish darts away from `x`, `force` as hard as from a tap, a burst of its gait drawn with `random`: facing away
 * at once, a turn under way given up, and the crumb it went for, and what it had in mind but to follow another. */
function startle(world: World, fish: Swimmer, x: number, force: number, random: Random): void {
    const { mind } = fish;
    dropTurn(fish);
    fish.facing = middleOf(fish).x < x ? 'left' : 'right';
    fish.dash = within(world.mindRandom, DASH_TIME) * force;
    fish.eating.meal = undefined;
    if (mind.aim?.kind !== 'follow') mind.aim = undefined;
    mind.fright = undefined;
    if (mind.shaken === 0) mind.tired = Math.min(mind.tired + TIRING * force, 1);
    mind.shaken = within(world.mindRandom, SPREAD.shaken);
    rouse(random, fish);
}

/** Those near a fish startled so hard from `x`, but the bold and those shaken already, take fright from it. */
function alarm(world: World, fish: Swimmer, x: number, force: number): void {
    const { mindRandom: random } = world;
    for (const other of world.fish) {
        if (other.mind.shaken > 0 || other.mind.fright || !mayStartle(world, other)) continue;
        const far = farFrom(other, middleOf(fish));
        if (far > SPREAD.far || random() < other.personality.temper.bold) continue;
        const left = force * within(random, SPREAD.left);
        if (left >= SPREAD.least) other.mind.fright = { wait: far / within(random, SPREAD.speed), x, force: left };
    }
}

/** A tap on the water: a ring, and the fish close by dart away from it. */
export function tap(world: World, x: number, y: number): void {
    ripple(world, x, y);
    world.trust = world.t + TRUST;
    const radius = within(world.mindRandom, STARTLE_RADIUS);
    const near = world.fish.filter((fish) => mayStartle(world, fish) && farFrom(fish, { x, y }) <= radius);
    for (const fish of near) startle(world, fish, x, 1, world.random);
    // All startled first: none of them takes fright from another
    for (const fish of near) alarm(world, fish, x, 1);
}

/** The frights under way, a step on: one that reaches its fish startles it. */
export function spreadFright(world: World): void {
    for (const fish of world.fish) {
        const { mind } = fish;
        mind.shaken = Math.max(mind.shaken - STEP, 0);
        if (!mind.fright) continue;
        mind.fright.wait -= STEP;
        if (mind.fright.wait > 0) continue;
        const { x, force } = mind.fright;
        mind.fright = undefined;
        if (!mayStartle(world, fish)) continue;
        startle(world, fish, x, force, world.mindRandom);
        alarm(world, fish, x, force);
    }
}
