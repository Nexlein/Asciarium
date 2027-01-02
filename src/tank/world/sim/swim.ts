// How a fish swims, step by step: its cruise and its gait, its moves and its roams, its tilt, its bubbles, braking
// held, darting off a tap, turning at a wall (turning.ts), going for a crumb (meals.ts) or on its way out.
import { between, drawCount, drawOne, within } from '../chance.ts';
import type { Random } from '../chance.ts';
import { smooth } from '../easing.ts';
import type { Gait, Move, Swim } from '../personality.ts';
import { diveAt } from '../ways/launch.ts';
import { blow, breathe, bubbleMouth } from './bubbles.ts';
import { courseOf } from './courses.ts';
import type { Course } from './courses.ts';
import { CARRIES, flowAt } from './currents.ts';
import type { Crumb } from './crumbs.ts';
import { crumbBehind, digest, mealOf, satedPace } from './meals.ts';
import { STEP, bobbed, climbTo, lineOf, middleOf, pastWall, room, swimmerOf, sway, topOf } from './place.ts';
import { clamp } from '../geometry.ts';
import { ripple } from './ripples.ts';
import { endTurn, startTurn } from './turning.ts';
import type { Stride, Swimmer, World } from './types.ts';

/** Seconds a fish coasts on at the start of a turn, slowing to a stop: the turn itself moves its characters. */
const COAST = 0.35;
/** Seconds a held fish takes to brake from its cruise to a stop, and one that darts off to get to its pace; else a fish
 * let go speeds up again in its own time (`habits.start` of its swim), gently at first. */
const BRAKE_TIME = 0.4;
/** A held fish keeps its body beating gently, at this share of its beat; one darting off beats faster, its pace
 * counted up to this many times its cruise. */
const HELD_BEAT = 0.3;
const MOST_BEAT = 2;
/** A fish darting off, startled (frights.ts) or in a sprint, gains this many times its speed for each second of it
 * still to go, more or less as hard as it darts (`habits.dash`): a longer dash starts faster, and dies down. */
const DASH_BOOST = 1.7;
/** A fish leaving past a wall swims at this many times its cruise, at its gait's best: it is on its way. */
export const EXIT_RUSH = 2.5;
/** A fish starts in the emptiest lane this far, in the tank's heights, from the height it likes; it goes to others as
 * far about it, every so many seconds, taking at least a second to get there. */
export const AROUND = 0.3;
const ROAM_WAIT = { roams: [6, 14], level: [24, 90], waves: [24, 90] } as const;
/** A fish going for a crumb climbs or dives toward it this many pixels a second, at most: faster than a crumb sinks
 * (KINDS in crumbs.ts). Done with a crumb, or with what it had in mind, it goes back to its lane, this many lanes a
 * second at most. */
const CHASE_CLIMB = 80;
const HOME_CLIMB = 0.08;
/** How much of its speed a gait asks for, going and at rest (a stroke's burst and glide are the fish's own,
 * `strides`); how many seconds each stride lasts. */
const STRIDES = {
    go: 1,
    rest: 0.12,
    strokes: { go: [0.5, 1.4], glide: [0.8, 2.2] },
    rests: { go: [5, 12], rest: [1.5, 4] }
} as const;
/** The moves: how long a sprint darts, how long a pause lasts, how high a hop goes (in the fish's heights) and how many
 * seconds one of its own height takes, a higher one longer, as what is thrown up does; how many bubbles at once and how
 * far apart, in pixels. The next move comes in `wait` times its fish's wait. */
const MOVING = {
    sprint: [0.6, 1],
    pause: [1, 2.5],
    hop: { height: [0.6, 1.2], time: 1.05 },
    bubbles: { count: [2, 3], apart: [8, 14] },
    wait: [0.5, 1.5]
} as const;

/** A fish breaks the surface: a ring on the water above it, and `bubbles` where it went in, rising back. */
export function splash(world: World, fish: Swimmer, bubbles: number): void {
    const { x: middle } = middleOf(fish);
    ripple(world, middle, world.tank.surface);
    for (let k = 0, at = fish.y; k < bubbles; k++, at += within(world.random, MOVING.bubbles.apart))
        blow(world, middle, at, fish, world.random);
}

/** Seconds a stride of a gait lasts: drawn for strokes and rests, for good at a steady gait. */
export function strideTime(random: Random, gait: Gait, kind: Stride): number {
    if (gait === 'steady') return Infinity;
    return within(
        random,
        kind === 'go' ? STRIDES[gait].go : gait === 'strokes' ? STRIDES.strokes.glide : STRIDES.rests.rest
    );
}

/** Seconds to a fish's next move: its wait, times a share drawn within `MOVING.wait`. */
export function moveWait(random: Random, every: number): number {
    return every * within(random, MOVING.wait);
}

/** Moves a fish's gait on: a stride over, the next is drawn, a burst after a glide, a rest after going, and back. */
function stride(world: World, fish: Swimmer): void {
    const { gait } = fish.personality.swim;
    fish.stride.left -= STEP;
    if (fish.stride.left > 0) return;
    const kind: Stride = fish.stride.kind !== 'go' ? 'go' : gait === 'strokes' ? 'glide' : 'rest';
    fish.stride = { kind, left: strideTime(world.random, gait, kind) };
}

/** A fish darting off, from a fright or a sprint, goes at once: a pause ends, its gait starts a stroke anew, at full
 * drive, so the dash is not muted by a glide or a rest. */
export function rouse(random: Random, fish: Swimmer): void {
    if (fish.move.now?.kind === 'pause') fish.move.now = undefined;
    fish.stride = { kind: 'go', left: strideTime(random, fish.personality.swim.gait, 'go') };
    fish.drive = Math.max(fish.drive, STRIDES.go);
}

/** The share of its speed a fish's gait and moves ask for now: its all going for a crumb or on its way out, none in a
 * pause; or what it has in mind asks. */
function driveFor(fish: Swimmer, course: Course | undefined): number {
    if (fish.eating.meal !== undefined || fish.exit) return STRIDES.go;
    if (course && !course.gait) return course.pace;
    return (course?.pace ?? 1) * gaitOf(fish);
}

/** The share of its speed a fish's gait and moves ask for now, left to itself. */
function gaitOf(fish: Swimmer): number {
    if (fish.move.now?.kind === 'pause') return 0;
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

/** Seconds before a fish goes to another height, by its path. */
export function roamWait(random: Random, { style }: Swim['path']): number {
    return within(random, ROAM_WAIT[style]);
}

/** Now and then, a roamer often, the others seldom, a fish goes to another height about the one it likes, easing in and
 * out, as fast as it climbs. Back from a crumb, or from what it had in mind, it eases back to its lane the same way. */
function roam(world: World, fish: Swimmer): void {
    const { path } = fish.personality.swim;
    // One that left its lane eases back to it first, till it is there, a turn's end on the way or not
    if (!fish.roam.now && fish.home !== undefined) {
        const took = Math.max(Math.abs(fish.home - fish.lane) / HOME_CLIMB, 1);
        fish.roam.now = { from: fish.lane, to: fish.home, time: 0, took };
    }
    if (!fish.roam.now) {
        fish.roam.next -= STEP;
        if (fish.roam.next > 0) return;
        fish.roam.next = roamWait(world.random, path);
        const to = clamp(path.height + between(world.random, -AROUND, AROUND), 0, 1);
        fish.roam.now = { from: fish.lane, to, time: 0, took: Math.max(Math.abs(to - fish.lane) / path.climb, 1) };
    }
    const { from, to, took } = fish.roam.now;
    fish.roam.now.time += STEP;
    const done = Math.min(fish.roam.now.time / took, 1);
    fish.lane = from + (to - from) * smooth(done);
    fish.line = lineOf(world.tank, fish.lane, fish.bob);
    if (done < 1) return;
    fish.roam.now = undefined;
    if (to === fish.home) fish.home = undefined;
}

/** A move under way goes on to its end; a fish free to (`may`) makes its next one when its wait is out: a sprint, a
 * pause, a hop if there is room above it, a few bubbles if it blows any. */
function moveOn(world: World, fish: Swimmer, may: boolean): void {
    const { random } = world;
    const { now } = fish.move;
    if (now) {
        now.left = Math.max(now.left - STEP, 0);
        if (now.kind === 'hop') fish.lift = now.height * Math.sin(Math.PI * (1 - now.left / now.took));
        if (now.left === 0) {
            fish.move.now = undefined;
            fish.lift = 0;
        }
        return;
    }
    if (!may) return;
    fish.move.next -= STEP;
    if (fish.move.next > 0) return;
    const { kinds, every } = fish.personality.swim.moves;
    fish.move.next = moveWait(random, every);
    // Far fish blow none: their bubbles would cross the planes in front of them, so they make their other move
    const kind: Move | undefined = drawOne(
        random,
        kinds.filter((move) => move !== 'bubbles' || fish.depth > 0)
    );
    if (kind === 'sprint') {
        fish.dash = within(random, MOVING.sprint);
        rouse(random, fish);
    }
    if (kind === 'pause') {
        const took = within(random, MOVING.pause);
        fish.move.now = { kind, left: took, took, height: 0 };
    }
    if (kind === 'hop') {
        const share = within(random, MOVING.hop.height);
        const height = share * fish.height;
        const took = MOVING.hop.time * Math.sqrt(share);
        if (fish.line - fish.bob - height >= world.tank.top) fish.move.now = { kind, left: took, took, height };
    }
    if (kind === 'bubbles') {
        const mouth = bubbleMouth(fish, fish.facing === 'right');
        const count = drawCount(random, MOVING.bubbles.count);
        for (let k = 0, y = mouth.y; k < count; k++, y -= within(random, MOVING.bubbles.apart))
            blow(world, mouth.x, y, fish, world.random);
    }
}

/** Tilts a fish's nose up as it climbs (`rising`, pixels a second), down as it dives, as far and as quick as it does;
 * a current leans it the way it blows (`leaning`, a share of its most). Level again while it is held or turns. */
function pitch(fish: Swimmer, rising: number, leaning: number, level: boolean): void {
    const { gain, most, ease } = fish.personality.swim.tilt;
    const aim = level ? 0 : clamp(rising * gain + leaning * most, -most, most);
    fish.pitch += (aim - fish.pitch) * Math.min(STEP * ease, 1);
}

/** Where a fish goes now: along, in pixels a second; out past a side, to a crumb, or after what it has in mind. */
interface Going {
    along: number;
    side: Extract<Swimmer['exit'], { way: 'side' }> | undefined;
    meal: Crumb | undefined;
    course: Course | undefined;
}

/** Starts a fish's turn round, if it needs one or has a whim of one, as it goes `along` so many pixels a second: on its
 * way out by a side, after a crumb, after what it has in mind, or roaming. */
function turnIfNeeded(world: World, fish: Swimmer, { along, side, meal, course }: Going): void {
    const { tank } = world;
    const heading = fish.facing === 'right' ? 1 : -1;
    const travel = room(tank, fish.width);
    const space = heading > 0 ? tank.left + travel - fish.x : fish.x - tank.left;
    // On its way out past a wall, facing away from it: it turns round, wherever it is
    if (side) {
        if (fish.facing !== side.toward) startTurn(world, fish, true, space);
        return;
    }
    // At a wall, as far before it as it coasts on (a dash too) and its turn may reach ahead; in a tank too narrow for
    // that, a quarter of the way, so a fish turned at one wall is not at the other at once. None while it dives or
    // comes in past a wall; one going up or down as it leaves turns at a wall too, never pressed against it
    const forward = Math.max(heading * along, 0);
    const coast = (forward * COAST) / 2;
    const ahead = Math.min(coast + fish.reach, travel / 4);
    // Room left once it coasted, one step's way allowed: the zone above is entered within a step
    const free = space - coast + forward * STEP;
    // Going for a crumb, it turns round only to face it, and swims on to the wall if it is there
    if (meal) {
        if (crumbBehind(fish, meal)) startTurn(world, fish, true, free);
    } else if (course?.face) {
        // So too with something in mind, which says which way it faces
        if (fish.facing !== course.face) startTurn(world, fish, true, free);
    } else if (space <= ahead) startTurn(world, fish, true, free);
    else if (world.random() < STEP / fish.personality.swim.habits.wander) startTurn(world, fish, false, free);
}

/** One step of a fish's swim. */
export function swim(world: World, fish: Swimmer): void {
    const { tank } = world;
    digest(fish);
    // The crumb it goes for: no other move, no roaming, its line after the crumb, at its best pace once it faces it
    const meal = mealOf(world, fish);
    // One past a wall swims in, never further out; once in, the walls hold it
    const coming = pastWall(tank, fish);
    // Held, it brakes and floats where it stopped, a turn under way paused; let go, it speeds up again. Chosen in the
    // list while still past a wall, it swims in first: braked there, it would stay out of sight
    const held = fish.id === world.held && !coming;
    const { habits } = fish.personality.swim;
    fish.going = held
        ? Math.max(fish.going - STEP / BRAKE_TIME, 0)
        : Math.min(fish.going + STEP / (fish.dash > 0 ? BRAKE_TIME : habits.start), 1);
    if (fish.going === 1) fish.rest = sway(fish, world.t);
    // Free, it goes its own way: its gait, its roaming, a move now and then; a move under way ends anyhow. A roam waits
    // for a move to end, so a hop stays below the top it was measured against. A dive goes its own way down to its
    // line, paused while it is held, as a turn is; falling from the sky, it dives once it splashes in
    const { dive, exit } = fish;
    if (dive?.fall && !held) dive.fall.time = Math.min(dive.fall.time + STEP, dive.fall.took);
    else if (dive && !held) dive.time = Math.min(dive.time + STEP, dive.took);
    // On its way out, it goes that way and no other; up or down, as the fade takes it (comings.ts)
    const side = exit?.way === 'side' ? exit : undefined;
    const vertical = exit?.way === 'side' ? undefined : exit;
    if (vertical) vertical.time = Math.min(vertical.time + STEP, vertical.took);
    const loose = !held && !fish.turn && !dive && !exit;
    // What it has in mind waits while it darts off; one going for a crumb has nothing else in mind
    const course = loose && !coming && fish.dash === 0 ? courseOf(world, fish) : undefined;
    if (loose) stride(world, fish);
    // One coming in past a wall roams once in
    if (loose && !fish.move.now && !coming && !meal && !fish.mind.aim) roam(world, fish);
    moveOn(world, fish, loose && fish.dash === 0 && !meal && !fish.mind.aim);
    fish.drive += (driveFor(fish, course) - fish.drive) * Math.min(STEP * fish.personality.swim.strides.ease, 1);
    // How much it moves at all: eased in from rest, out into a turn
    let own = smooth(fish.going);
    if (fish.turn) {
        if (!held) fish.turning += STEP;
        own *= Math.max(1 - fish.turning / COAST, 0);
    }
    let pace = own * fish.drive * moodOf(fish, world.t);
    if (fish.dash > 0) {
        pace *= 1 + DASH_BOOST * habits.dash * fish.dash;
        fish.dash = Math.max(fish.dash - STEP, 0);
    }
    if (meal && !fish.turn) pace *= fish.personality.appetite.rush;
    if (side && !fish.turn) pace *= EXIT_RUSH;
    pace *= satedPace(fish);
    fish.pace = pace;
    fish.beat += fish.personality.swim.beat * (HELD_BEAT + (1 - HELD_BEAT) * Math.min(pace, MOST_BEAT)) * STEP;
    const heading = fish.facing === 'right' ? 1 : -1;
    const travel = room(tank, fish.width);
    // A current carries it along by as much, once it is in the water, past the wall
    const flow = coming || dive?.fall ? 0 : own * habits.drift * flowAt(world, middleOf(fish).x);
    const along = heading * fish.speed * pace + CARRIES[fish.depth] * flow;
    // On its way out past a wall, no wall holds it
    const swum = fish.x + along * STEP;
    fish.x = side ? swum : clamp(swum, Math.min(tank.left, fish.x), Math.max(tank.left + travel, fish.x));
    if (meal) climbTo(world, fish, topOf(fish, meal.y), CHASE_CLIMB);
    else if (course) climbTo(world, fish, course.top, course.climb);
    const before = fish.y;
    fish.y = bobbed(fish, world.t);
    // Diving, its nose points down as steep as it falls, and comes up level with its line
    if (dive) fish.pitch = -dive.nose * diveAt(dive.time / dive.took).nose;
    else if (vertical) fish.pitch = -vertical.nose * diveAt(1 - vertical.time / vertical.took).nose;
    else pitch(fish, (before - fish.y) / STEP, -heading * flow, !loose);
    if (dive?.fall && dive.fall.time === dive.fall.took) {
        splash(world, fish, dive.fall.bubbles);
        delete dive.fall;
    }
    if (dive && dive.time === dive.took) fish.dive = undefined;
    breathe(world, fish, heading > 0);
    if (fish.turn && fish.turning >= fish.turn.seconds) endTurn(world, fish);
    else if (!fish.turn && (side || !(held || dive || coming)))
        turnIfNeeded(world, fish, { along, side, meal, course });
}

/** The visitor looks at this fish: it brakes to a stop, once in if it still comes in past a wall, and the one held
 * before swims on. A turn under way waits where it is, but for a snap or a scramble: half done, they would look broken,
 * so they end at once. */
export function hold(world: World, id: string): void {
    world.held = id;
    const fish = swimmerOf(world, id);
    if (fish?.turn?.style === 'snap' || fish?.turn?.style === 'scramble') endTurn(world, fish);
}

/** The visitor looks away from this fish. A fish that is not the held one changes nothing. */
export function release(world: World, id: string): void {
    if (world.held === id) world.held = undefined;
}
