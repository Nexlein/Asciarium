// Where a fish is: the walls, its lanes and its line, its bob about it, its shape for a turn. Shared by every module
// that moves a fish.
import { diveAt } from '../ways/launch.ts';
import type { TurnShape } from '../turns.ts';
import type { Swimmer, Tank, World } from './types.ts';

/** One step of the world, in seconds: as often as most screens draw. */
export const STEP = 1 / 60;
/** How much of its bob a held fish keeps, about where it was caught: a float of a few pixels, so a mouse kept still
 * stays on it. */
const HELD_BOB = 0.2;

/** This value kept between `low` and `high`; `low` when there is no room between them. */
export function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/** How far a fish's left edge may travel: none in a tank narrower than the fish, which then stays at the left wall. */
export function room(tank: Tank, width: number): number {
    return Math.max(tank.right - width - tank.left, 0);
}

/** The middle of a fish's line. */
export function middleOf(fish: Pick<Swimmer, 'x' | 'y' | 'width' | 'height'>): { x: number; y: number } {
    return { x: fish.x + fish.width / 2, y: fish.y + fish.height / 2 };
}

/** How far the middle of a fish's line is from there, in pixels. */
export function farFrom(fish: Swimmer, { x, y }: { x: number; y: number }): number {
    const at = middleOf(fish);
    return Math.hypot(at.x - x, at.y - y);
}

/** Where the top of a fish's line is, the middle of it at this height. */
export const topOf = (fish: Pick<Swimmer, 'height'>, middle: number) => middle - fish.height / 2;

/** Which way a fish goes, 1 right, -1 left: the way it will face, once it turns round. */
export function wayOf(fish: Pick<Swimmer, 'facing' | 'turn'>): number {
    return (fish.facing === 'right') === !fish.turn ? 1 : -1;
}

/** How far ahead of a fish's nose this is, across, the way it goes; below 0, its nose is past it. */
export function noseTo(fish: Swimmer, x: number): number {
    return (x - middleOf(fish).x) * wayOf(fish) - fish.width / 2;
}

/** The fish of this id, while it is in the world. */
export function swimmerOf(world: World, id: string): Swimmer | undefined {
    return world.fish.find((fish) => fish.id === id);
}

/** Whether a fish is still past a wall, coming in (addFish): out of the tank, and out of sight. */
export function pastWall(tank: Tank, fish: Pick<Swimmer, 'x' | 'width'>): boolean {
    return fish.x < tank.left || fish.x > tank.left + room(tank, fish.width);
}

/** Whether a fish swims in sight: past no wall, and done diving in or rising from the floor (addFish). */
export function inSight(world: World, fish: Swimmer): boolean {
    return !fish.dive && !pastWall(world.tank, fish);
}

/** Whether a fish swims free: in sight, staying, not looked at. Only then does it go for a crumb, or for what it has in
 * mind. */
export function isFree(world: World, fish: Swimmer): boolean {
    return fish.id !== world.held && !fish.exit && inSight(world, fish);
}

/** A dive starts with its line's top this share of its height below the surface: just under it. */
const DIVE_UNDER = 0.25;

/** How far above a line at `level` a fish of this `height` is just under the surface, as a dive starts (`up`); below 0,
 * how far below it the bottom of the water is (`down`). */
export function heightTo(tank: Tank, height: number, level: number, way: 'up' | 'down'): number {
    return way === 'up' ? Math.max(level - tank.surface - height * DIVE_UNDER, 0) : level - tank.bottom;
}

/** The lane whose line is nearest `y`: the top or the bottom one, from beyond the water. */
export function laneAt(tank: Tank, y: number, bob: number): number {
    const span = tank.bottom - tank.top - 2 * bob;
    return span > 0 ? clamp((y - tank.top - bob) / span, 0, 1) : 0;
}

/** The line of a lane: its bob stays inside the tank, unless the tank is lower than the bob. */
export function lineOf(tank: Tank, lane: number, bob: number): number {
    return tank.top + bob + lane * Math.max(tank.bottom - tank.top - 2 * bob, 0);
}

/** A fish leaves its lane, to a crumb or for what it has in mind: a pause ends, and the lane it swam in is kept to go
 * back to, or the one it was going back to already. */
export function leaveLane(fish: Swimmer): void {
    fish.home ??= fish.roam.now ? fish.roam.now.to : fish.lane;
    fish.roam.now = undefined;
    fish.move.now = undefined;
}

/** Moves a fish's line so its top comes to `top`, `climb` pixels a second at most, its bob kept, within the tank's
 * lanes. */
export function climbTo({ tank }: World, fish: Swimmer, top: number, climb: number): void {
    const target = top - (fish.y - fish.line);
    const most = climb * STEP;
    fish.roam.now = undefined;
    fish.lane = laneAt(tank, fish.line + clamp(target - fish.line, -most, most), fish.bob);
    fish.line = lineOf(tank, fish.lane, fish.bob);
}

/** Where in its bob a fish is at `t`, from -1 (top) to 1 (bottom): its path's wave, and a quicker one under it. */
export function sway(fish: Pick<Swimmer, 'phase' | 'personality'>, t: number): number {
    const { rate, wobble, kick } = fish.personality.swim.path;
    const at = t * rate + fish.phase;
    return (1 - wobble) * Math.sin(at) + wobble * Math.sin(kick * at + fish.phase);
}

/** How much of its bob a fish swims through, going this share of its speed: a little of it at rest. */
export function bobReach(going: number): number {
    return HELD_BOB + (1 - HELD_BOB) * going;
}

/** Where a fish is up and down at `t`: held, its bob shrinks about where it was caught, and grows back as it swims
 * off; a hop lifts it, less as it brakes, so a fish held mid-hop stays under a mouse kept still; a dive has it above
 * its line still, less and less (launch.ts), and a fall above that, faster and faster; a way out up or down takes it
 * away from its line, faster and faster. */
export function bobbed(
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

/** A fish's shape, for its turns: how far a U may rise or sink, its line's bob and a hop's lift kept in the tank. */
export function shapeOf(tank: Tank, fish: Swimmer): TurnShape {
    return {
        count: fish.count,
        advance: fish.width / fish.count,
        size: fish.height,
        head: fish.head,
        room: { up: fish.line - fish.bob - fish.lift - tank.top, down: tank.bottom - fish.line - fish.bob }
    };
}
