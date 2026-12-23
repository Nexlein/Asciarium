import { describe, expect, it } from 'vitest';
import { addFish } from './entering.ts';
import { TANK, plain, run } from './fixture.ts';
import { leaveBy } from './leaving.ts';
import { STEP, lineOf, pastWall } from './place.ts';
import { hold } from './swim.ts';
import type { Swimmer, Tank, World } from './types.ts';
import { advance, createWorld, removeFish, resize } from './world.ts';

describe('time', () => {
    it('moves in whole steps: a frame shorter than a step waits for the next one', () => {
        const world = createWorld(1, TANK);
        advance(world, STEP / 2);
        expect(world.t).toBe(0);
        advance(world, STEP / 2);
        expect(world.t).toBeCloseTo(STEP, 9);
    });

    it('takes a frame time that is no time (NaN, negative) as nothing, and moves on at the next frame', () => {
        const world = createWorld(1, TANK);
        advance(world, Number.NaN);
        advance(world, -1);
        expect(world.t).toBe(0);
        advance(world, STEP);
        expect(world.t).toBeCloseTo(STEP, 9);
    });

    it('skips a long gap, a tab left in the background, instead of replaying it', () => {
        const world = createWorld(1, TANK);
        advance(world, 10);
        expect(world.t).toBeLessThanOrEqual(0.25);
        advance(world, STEP);
        expect(world.t).toBeLessThanOrEqual(0.25 + STEP);
    });
});

/** Where every fish is after `seconds`, in a world of `count` fish made from `seed`. */
function pathOf(seed: number, count: number, seconds: number): string[] {
    const world = createWorld(seed, TANK);
    for (let i = 0; i < count; i++) addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 1 });
    for (let t = 0; t < seconds; t += 0.2) advance(world, 0.2);
    return world.fish.map((fish) => `${fish.x.toFixed(3)},${fish.y.toFixed(3)},${fish.facing}`);
}

describe('the random', () => {
    it('is seeded: one seed gives one path, another seed another', () => {
        expect(pathOf(3, 6, 30)).toEqual(pathOf(3, 6, 30));
        expect(pathOf(4, 6, 30)).not.toEqual(pathOf(3, 6, 30));
    });
});

describe('a fish taken out', () => {
    it('leaves the world, and its hold with it', () => {
        const world = createWorld(1, TANK);
        addFish(world, { id: 'a', width: 80, height: 18, count: 8, depth: 1 });
        addFish(world, { id: 'b', width: 80, height: 18, count: 8, depth: 1 });
        hold(world, 'a');
        removeFish(world, 'a');
        expect(world.fish.map((fish) => fish.id)).toEqual(['b']);
        expect(world.held).toBeUndefined();
    });
});

describe('a resized tank', () => {
    it('keeps every fish inside, and in the same place relative to the walls', () => {
        const world = createWorld(5, TANK);
        const middle = addFish(world, { id: 'middle', width: 90, height: 18, count: 8, depth: 1 });
        for (let i = 0; i < 7; i++) addFish(world, { id: `f${i}`, width: 90, height: 18, count: 8, depth: 1 });
        middle.x = (TANK.left + TANK.right - middle.width) / 2;
        hold(world, middle.id);
        const phone: Tank = { left: 10, right: 380, top: 150, bottom: 600, surface: 20 };
        resize(world, phone);
        for (const fish of world.fish) {
            expect(fish.x).toBeGreaterThanOrEqual(phone.left);
            expect(fish.x + fish.width).toBeLessThanOrEqual(phone.right);
            expect(fish.y).toBeGreaterThanOrEqual(phone.top);
            expect(fish.y).toBeLessThanOrEqual(phone.bottom);
        }
        expect(middle.x).toBeCloseTo((phone.left + phone.right - middle.width) / 2, 6);
    });

    it('its top alone moved, keeps every fish on its line; those pushed down keep their share of the way', () => {
        const world = createWorld(5, TANK);
        for (let i = 0; i < 8; i++) addFish(world, { id: `f${i}`, width: 90, height: 18, count: 8, depth: 1 });
        const lines = world.fish.map((fish) => fish.line);
        const lanes = world.fish.map((fish) => fish.lane);
        const lower: Tank = { ...TANK, top: TANK.top + 160 };
        resize(world, lower);
        const pushed = world.fish.filter((fish, i) => lines[i]! < lower.top + fish.bob);
        expect(pushed.length).toBeGreaterThan(1);
        expect(pushed.length).toBeLessThan(5);
        for (const [i, fish] of world.fish.entries()) {
            if (pushed.includes(fish)) expect(fish.lane).toBe(lanes[i]);
            else expect(fish.line).toBeCloseTo(lines[i]!, 6);
        }
        // Swimming on, none jumps back to the lane it had
        const now = world.fish.map((fish) => fish.line);
        run(world, 0.1);
        for (const [i, fish] of world.fish.entries()) expect(Math.abs(fish.line - now[i]!)).toBeLessThan(6);
    });

    it('its top alone moved, keeps the line a fish roams to and the one it goes back to after a meal, with no jump', () => {
        const world = createWorld(5, TANK);
        const fish = addFish(world, { id: 'a', width: 90, height: 18, count: 8, depth: 1 });
        // From a line the new top covers
        fish.roam.now = { from: 0.05, to: 0.8, time: 1, took: 4 };
        fish.eating.home = 0.7;
        run(world, 1);
        const lines = () => [fish.roam.now!.to, fish.eating.home!].map((lane) => lineOf(world.tank, lane, fish.bob));
        const before = lines();
        const at = fish.line;
        resize(world, { ...TANK, top: TANK.top + 60 });
        for (const [i, line] of lines().entries()) expect(line).toBeCloseTo(before[i]!, 6);
        run(world, STEP);
        expect(Math.abs(fish.line - at)).toBeLessThan(2);
    });

    it('narrower than a fish, keeps it at the left wall, still', () => {
        const world = createWorld(5, TANK);
        const fish = addFish(world, { id: 'a', width: 90, height: 18, count: 8, depth: 1 });
        resize(world, { left: 10, right: 60, top: 150, bottom: 160, surface: 20 });
        run(world, 5);
        expect(fish.x).toBe(10);
        expect(Number.isFinite(fish.y)).toBe(true);
    });
});

/** A phone's tank upright, and on its side: its fish are larger there, by as much as their font (fishSize). */
const UPRIGHT: Tank = { left: 16, right: 374, top: 130, bottom: 654, surface: 26 };
const SIDEWAYS: Tank = { left: 16, right: 828, top: 98, bottom: 273, surface: 26 };
const SMALL = { width: 80, height: 16 };
const LARGE = { width: 90, height: 18 };

/** The phone turned to `tank`: every fish takes its size there first, then the world fits them in, as the page lays
 * the tank out (tank.ts). */
function turnPhone(world: World, tank: Tank, size: typeof SMALL): void {
    for (const fish of world.fish) Object.assign(fish, size);
    resize(world, tank);
}

/** A plain fish on an upright phone, against the right wall, facing it. */
function atTheRightWall(): { world: World; fish: Swimmer } {
    const world = createWorld(1, UPRIGHT);
    const fish = addFish(world, { personality: plain(), id: 'a', ...SMALL, count: 8, depth: 1 });
    fish.x = UPRIGHT.right - SMALL.width;
    fish.facing = 'right';
    return { world, fish };
}

describe('a phone turned round, its fish grown with it', () => {
    it('keeps a fish at the right wall in the tank, and it turns round there', () => {
        const { world, fish } = atTheRightWall();
        turnPhone(world, SIDEWAYS, LARGE);
        expect(fish.x + fish.width).toBeCloseTo(SIDEWAYS.right, 9);
        run(world, 10);
        expect(fish.facing).toBe('left');
        expect(fish.x + fish.width).toBeLessThan(SIDEWAYS.right - 20);
    });

    it('one held at the right wall stays held, in the tank', () => {
        const { world, fish } = atTheRightWall();
        hold(world, fish.id);
        turnPhone(world, SIDEWAYS, LARGE);
        run(world, 5);
        expect(fish.x + fish.width).toBeCloseTo(SIDEWAYS.right, 0);
        expect(pastWall(world.tank, fish)).toBe(false);
    });

    it('one in the middle of its turn at the right wall gives it up there, and turns round again', () => {
        const { world, fish } = atTheRightWall();
        run(world, 0.2);
        expect(fish.turn).toBeDefined();
        turnPhone(world, SIDEWAYS, LARGE);
        expect(fish.turn).toBeUndefined();
        expect(fish.x + fish.width).toBeCloseTo(SIDEWAYS.right, 9);
        run(world, 10);
        expect(fish.facing).toBe('left');
        expect(pastWall(world.tank, fish)).toBe(false);
    });

    it('one swimming off the right wall already swims on from where it is, without a jump, back in the tank', () => {
        const { world, fish } = atTheRightWall();
        fish.facing = 'left';
        turnPhone(world, SIDEWAYS, LARGE);
        expect(fish.x + fish.width).toBeCloseTo(SIDEWAYS.right + 10, 9);
        run(world, 2);
        expect(pastWall(world.tank, fish)).toBe(false);
    });

    it('one on its way out past the right wall goes on out', () => {
        const { world, fish } = atTheRightWall();
        leaveBy(world, fish, { way: 'side', beyond: 40 });
        run(world, 0.5);
        const out = fish.x + fish.width - UPRIGHT.right;
        expect(out).toBeGreaterThan(5);
        turnPhone(world, SIDEWAYS, LARGE);
        expect(fish.x + fish.width - SIDEWAYS.right).toBeCloseTo(out + 10, 9);
        run(world, 5);
        expect(fish.x).toBeGreaterThan(SIDEWAYS.right + 40);
    });

    it('one on its way up at the right wall leaves within the tank, and turns round there as ever', () => {
        const { world, fish } = atTheRightWall();
        leaveBy(world, fish, { way: 'up', took: 3, nose: 30 });
        turnPhone(world, SIDEWAYS, LARGE);
        run(world, 2.5);
        expect(fish.facing).toBe('left');
        expect(pastWall(world.tank, fish)).toBe(false);
    });

    it.each(['right', 'left'] as const)(
        'one coming in facing %s comes in all the same, the phone turned either way',
        (facing) => {
            const world = createWorld(1, SIDEWAYS);
            const from = { way: 'in', middle: 200, facing, beyond: 40, after: 0 } as const;
            const fish = addFish(world, { personality: plain(), id: 'a', ...LARGE, count: 8, depth: 1 }, from);
            // How far out its left edge is from the last place in the tank: the fish and the 40 pixels beyond it
            const out = () => (facing === 'right' ? world.tank.left - fish.x : fish.x + fish.width - world.tank.right);
            expect(out()).toBeCloseTo(130, 9);
            turnPhone(world, UPRIGHT, SMALL);
            // Smaller, no nearer: still wholly out of sight
            const shrunk = out();
            expect(shrunk).toBeGreaterThanOrEqual(SMALL.width + 40);
            turnPhone(world, SIDEWAYS, LARGE);
            expect(out()).toBeCloseTo(130, 9);
            turnPhone(world, UPRIGHT, SMALL);
            run(world, shrunk / fish.speed + 0.5);
            expect(pastWall(world.tank, fish)).toBe(false);
            expect(fish.facing).toBe(facing);
        }
    );
});
