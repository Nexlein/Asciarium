import { describe, expect, it } from 'vitest';
import { addFish } from './entering.ts';
import { TANK, run } from './fixture.ts';
import { STEP } from './place.ts';
import { hold } from './swim.ts';
import type { Tank } from './types.ts';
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

    it('narrower than a fish, keeps it at the left wall, still', () => {
        const world = createWorld(5, TANK);
        const fish = addFish(world, { id: 'a', width: 90, height: 18, count: 8, depth: 1 });
        resize(world, { left: 10, right: 60, top: 150, bottom: 160, surface: 20 });
        run(world, 5);
        expect(fish.x).toBe(10);
        expect(Number.isFinite(fish.y)).toBe(true);
    });
});
