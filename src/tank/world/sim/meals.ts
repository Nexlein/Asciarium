// The fish and the crumbs (docs/adr/0038-feeding-the-fish.md): hunger, which fish goes for which crumb, its chase
// and its gulp. What needs no fish, the pinch and a crumb's fall, is crumbs.ts's.
import { GULP_TIME, MAX_CRUMBS, atMouth, drawPinch, inWater, mealFor, moveCrumb, reaches } from './crumbs.ts';
import type { Crumb, Eater, Head } from './crumbs.ts';
import { blow, bubbleMouth, surfaceAt } from './bubbles.ts';
import { STEP, clamp, laneAt, lineOf, pastWall } from './place.ts';
import { ripple } from './ripples.ts';
import type { Swimmer, Tank, World } from './types.ts';

/** A fish going for a crumb climbs or dives toward it this many pixels a second, at most: faster than a crumb sinks
 * (KINDS in crumbs.ts). Done, it goes back to its lane, this many lanes a second at most. One full swims SATED_SLOW
 * slower, easing back to its pace over SATED_TIME seconds; full is a hunger under FULL. */
const CHASE_CLIMB = 80;
export const HOME_CLIMB = 0.08;
const SATED_SLOW = 0.35;
const SATED_TIME = 20;
const FULL = 0.05;
/** Crumbs with no sand under them rest this many pixels under the fish's lowest line. */
const UNDER_FISH = 40;
/** Seconds after a pinch falls in before the fish that went for it are told: as long as the crumbs take to sink
 * among them, and the fish to see them. */
const NEWS_AFTER = 5;

/** Hungry again in its own time; a gulp, and the slow swim of a fish full, wear off. */
export function digest(fish: Swimmer): void {
    fish.eating.hunger = Math.min(fish.eating.hunger + STEP / fish.personality.appetite.regrow, 1);
    fish.eating.gulp = Math.max(fish.eating.gulp - STEP, 0);
    fish.eating.sated = Math.max(fish.eating.sated - STEP, 0);
}

/** The crumb a fish goes for, if it is still there. */
export function mealOf(world: World, fish: Swimmer): Crumb | undefined {
    return fish.eating.meal === undefined ? undefined : world.crumbs.find(({ id }) => id === fish.eating.meal);
}

/** The share of its pace a fish full swims at: SATED_SLOW slower at first, easing back over SATED_TIME seconds. */
export function satedPace(fish: Swimmer): number {
    return 1 - (SATED_SLOW * fish.eating.sated) / SATED_TIME;
}

/** Where a fish's mouth is: the middle of its head's character's edge. */
function mouthOf(fish: Swimmer): { x: number; y: number } {
    return { x: fish.facing === 'right' ? fish.x + fish.width : fish.x, y: fish.y + fish.height / 2 };
}

/** A fish's head as crumbs.ts sees it: its front half and a character ahead, its mouth's height. */
function headOf(fish: Swimmer): Head {
    const middle = fish.x + fish.width / 2;
    const character = fish.width / fish.count;
    const y = fish.y + fish.height / 2;
    return fish.facing === 'right'
        ? { left: middle, right: fish.x + fish.width + character, y, height: fish.height }
        : { left: fish.x - character, right: middle, y, height: fish.height };
}

/** Whether a crumb is behind a fish's middle: it must turn round to take it. */
export function crumbBehind(fish: Swimmer, crumb: Crumb): boolean {
    const middle = fish.x + fish.width / 2;
    return fish.facing === 'right' ? crumb.x < middle : crumb.x > middle;
}

/** A fish going for a crumb moves its line toward it, CHASE_CLIMB pixels a second at most, its bob kept: its mouth
 * comes level with the crumb, within the tank's lanes. */
export function towardCrumb(world: World, fish: Swimmer, crumb: Crumb): void {
    const { tank } = world;
    const target = crumb.y - fish.height / 2 - (fish.y - fish.line);
    const climb = CHASE_CLIMB * STEP;
    fish.roam.now = undefined;
    fish.lane = laneAt(tank, fish.line + clamp(target - fish.line, -climb, climb), fish.bob);
    fish.line = lineOf(tank, fish.lane, fish.bob);
}

/** Where a crumb at this x rests: on the sand's top, or a little under the fish's lowest line without it. */
export function restAt({ sand, bottom }: Tank, x: number): number {
    if (!sand || sand.tops.length === 0) return bottom + UNDER_FISH;
    const at = clamp(Math.floor((x - sand.left) / sand.step), 0, sand.tops.length - 1);
    return sand.tops[at]!;
}

/** Whether a fish may go for a crumb, or keep going: on a plane that reaches the crumbs, not looked at, in the water
 * and in sight, staying. The far ones are too far behind: crumbs fall in front, with the bubbles. */
function mayEat(world: World, fish: Swimmer): boolean {
    return fish.depth > 0 && fish.id !== world.held && !fish.dive && !fish.exit && !pastWall(world.tank, fish);
}

/** A fish as crumbs.ts sees it: its mouth, how soon and how far it sees a crumb, and the heights its mouth reaches. */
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
    fish.eating.hunger = Math.max(fish.eating.hunger - 1 / fish.personality.appetite.bites, 0);
    fish.eating.gulp = GULP_TIME;
    if (fish.eating.hunger < FULL) fish.eating.sated = SATED_TIME;
    fish.eating.meal = undefined;
    const mouth = bubbleMouth(fish, fish.facing === 'right');
    blow(world, mouth.x, mouth.y, fish, world.random);
}

/** A fish goes for a crumb: a pause ends, and the lane it swam in is kept to go back to, or the one it was
 * going back to already. */
function startChase(fish: Swimmer, crumb: Crumb): void {
    fish.eating.meal = crumb.id;
    fish.eating.home ??= fish.roam.now ? fish.roam.now.to : fish.lane;
    fish.roam.now = undefined;
    fish.move.now = undefined;
}

/** The fish and the crumbs, each step. One with its crumb at its mouth eats it; one whose crumb is gone, on the sand
 * or sunk out of its reach gives it up, and goes back to its lane (roam). Then each hungry fish that is free looks for
 * the nearest crumb it sees, which fewer than CHASERS seek. */
export function feed(world: World): void {
    const eaten = new Set<number>();
    const chasers = new Map<number, number>();
    for (const fish of world.fish) {
        if (fish.eating.meal === undefined) continue;
        const crumb = world.crumbs.find(({ id }) => id === fish.eating.meal);
        // Gone, on the sand, sunk out of its reach, or the fish no longer free to: given up
        if (!crumb || eaten.has(crumb.id) || !inWater(crumb) || !mayEat(world, fish)) {
            fish.eating.meal = undefined;
            continue;
        }
        // Not as it turns round: its characters are spread
        if (!fish.turn && atMouth(headOf(fish), crumb)) {
            eaten.add(crumb.id);
            eat(world, fish);
            continue;
        }
        if (!reaches(eaterOf(world, fish), crumb)) {
            fish.eating.meal = undefined;
            continue;
        }
        chasers.set(crumb.id, (chasers.get(crumb.id) ?? 0) + 1);
    }
    if (eaten.size > 0) world.crumbs = world.crumbs.filter(({ id }) => !eaten.has(id));
    for (const fish of world.fish) {
        // A gulp ends before the next crumb, and a hop, a second at most: cut short, the fish would drop in one step
        const busy = fish.eating.meal !== undefined || fish.eating.gulp > 0 || fish.move.now?.kind === 'hop';
        const free = !busy && mayEat(world, fish);
        if (!free || fish.eating.hunger < fish.personality.appetite.want) continue;
        const crumb = mealFor(eaterOf(world, fish), world.crumbs, chasers);
        if (!crumb) continue;
        startChase(fish, crumb);
        chasers.set(crumb.id, (chasers.get(crumb.id) ?? 0) + 1);
        world.pinches.find(({ id }) => id === crumb.pinch)?.sought.add(fish.id);
    }
}

/** Every crumb sinks, rests on the sand or fades a step, inside the walls; one faded leaves the world. */
export function sinkCrumbs(world: World): void {
    const walls = { left: world.tank.left, right: world.tank.right };
    world.crumbs = world.crumbs.filter((crumb) => moveCrumb(crumb, STEP, walls, (x) => restAt(world.tank, x)));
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
