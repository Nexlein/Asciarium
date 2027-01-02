// The tank's world, apart from the page (docs/adr/0018-tank-engine.md): plain data and functions, no DOM, so a test
// runs it in Node. Every length is a CSS pixel of the tank; the renderer measures, the world only moves things.
import { seeded } from '../chance.ts';
import { blowVents, drawBubbling, riseBubbles } from './bubbles.ts';
import { passCurrents } from './currents.ts';
import { spreadFright } from './frights.ts';
import { feed, restAt, sinkCrumbs } from './meals.ts';
import { think } from './minds.ts';
import { STEP, bobbed, laneAt, lineOf, room } from './place.ts';
import { clamp } from '../geometry.ts';
import { fadeRipples } from './ripples.ts';
import { release, swim } from './swim.ts';
import { dropTurn, endTurn, measureReach } from './turning.ts';
import type { Swimmer, Tank, World } from './types.ts';

/** The longest gap between two frames the world plays, in seconds. */
export const MAX_GAP = 0.25;

/** Sets the vents' sequence apart from the world's. */
const VENT_SALT = 0x5e_a7_e5_75;
/** Sets the minds' sequence apart from the world's. */
const MIND_SALT = 0x3c_19_b4_d2;
/** Sets the rings' sequence apart from the world's. */
const RING_SALT = 0x62_d5_0e_97;
/** Sets the currents' sequence apart from the world's. */
const CURRENT_SALT = 0x1f_83_6a_0b;

export function createWorld(seed: number, tank: Tank): World {
    const ventRandom = seeded(seed ^ VENT_SALT);
    return {
        tank,
        t: 0,
        fish: [],
        held: undefined,
        bubbles: [],
        bubbling: drawBubbling(ventRandom),
        vents: [],
        ripples: [],
        bubbleId: 0,
        random: seeded(seed),
        ventRandom,
        mindRandom: seeded(seed ^ MIND_SALT),
        ringRandom: seeded(seed ^ RING_SALT),
        currents: { now: undefined, next: Infinity, random: seeded(seed ^ CURRENT_SALT) },
        mouse: undefined,
        trust: 0,
        passers: [],
        sights: [],
        pending: 0,
        crumbs: [],
        pinches: [],
        crumbId: 0,
        pinchId: 0
    };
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

/** Takes a fish out of the world (swapped for another): the lane it held is free again. */
export function removeFish(world: World, id: string): void {
    world.fish = world.fish.filter((fish) => fish.id !== id);
    release(world, id);
}

/** The tank changed size (a resized window, a turned phone): every fish keeps its place relative to the walls. Where
 * only its top moved (a phone's words, one row more or less), every fish keeps the line it swims on; one now over the
 * top goes as far down as it was in the tank before, so those pushed down do not end on one line. */
export function resize(world: World, tank: Tank): void {
    const before = world.tank;
    world.tank = tank;
    const topOnly = tank.left === before.left && tank.right === before.right && tank.bottom === before.bottom;
    for (const fish of world.fish) {
        if (topOnly && tank.top !== before.top) keepLines(fish, before, tank);
        measureReach(world, fish);
        // A turn drawn for the fish's old size would put its characters apart or on top of each other: dropped
        if (fish.turn && (fish.turn.advance !== fish.width / fish.count || fish.turn.size !== fish.height))
            dropTurn(fish);
        const travel = room(before, fish.width);
        const across = travel > 0 ? clamp((fish.x - before.left) / travel, 0, 1) : 0;
        // One still past a wall stays as far out, if it swims back in or leaves that way. Any other was in the tank and
        // grew past its wall: kept out facing it, it could neither swim in nor turn round, so the wall holds it
        const past = fish.x - clamp(fish.x, before.left, before.left + travel);
        const comesIn = past < 0 === (fish.facing === 'right');
        const out = comesIn || fish.exit?.way === 'side' ? past : 0;
        fish.x = tank.left + across * room(tank, fish.width) + out;
        fish.line = lineOf(tank, fish.lane, fish.bob);
        fish.y = bobbed(fish, world.t);
    }
    // Crumbs on the sand stay on it, as it is drawn now, and in the tank
    for (const crumb of world.crumbs) {
        if (crumb.rested === undefined) continue;
        crumb.x = clamp(crumb.x, tank.left, tank.right);
        crumb.y = restAt(tank, crumb.x);
    }
}

/** Every lane this fish swims in or goes to, on the line it had in the tank before, if still in it. */
function keepLines(fish: Swimmer, before: Tank, tank: Tank): void {
    const kept = (lane: number) => {
        const line = lineOf(before, lane, fish.bob);
        return line < tank.top + fish.bob ? lane : laneAt(tank, line, fish.bob);
    };
    fish.lane = kept(fish.lane);
    // On its way to another line, it goes on from where it is, in the time it had left
    const { now } = fish.roam;
    if (now) fish.roam.now = { from: fish.lane, to: kept(now.to), time: 0, took: Math.max(now.took - now.time, 1) };
    if (fish.home !== undefined) fish.home = kept(fish.home);
}

/** One step of the world: the current, the frights, the meals, what each fish has in mind, then each fish, the crumbs,
 * the vents, the bubbles and the ripples. */
function step(world: World): void {
    world.t += STEP;
    passCurrents(world);
    spreadFright(world);
    feed(world);
    think(world);
    for (const fish of world.fish) swim(world, fish);
    sinkCrumbs(world);
    blowVents(world);
    riseBubbles(world);
    fadeRipples(world);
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
