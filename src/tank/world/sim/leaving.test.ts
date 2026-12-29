import { describe, expect, it } from 'vitest';
import { PLAIN_SWIM } from '../personality.ts';
import type { Swim } from '../personality.ts';
import { addFish } from './entering.ts';
import type { Launch } from './entering.ts';
import { TANK, cruising, plain, run } from './fixture.ts';
import { isOut, leaveBy, sideTime } from './leaving.ts';
import { scatter } from './meals.ts';
import { tap } from './frights.ts';
import { EXIT_RUSH } from './swim.ts';
import type { Swimmer } from './types.ts';
import { createWorld } from './world.ts';

/** A fish cruising at `x`, facing `facing`, sent out past a wall 30 px beyond it. */
function leaving(x: number, facing: Swimmer['facing']) {
    const { world, fish } = cruising();
    fish.x = x;
    fish.facing = facing;
    leaveBy(world, fish, { way: 'side', beyond: 30 });
    return { world, fish };
}

describe('a fish leaving past a wall', () => {
    it('swims out past the wall it faces when that one is nearer, at its rush, never turning back', () => {
        const { world, fish } = leaving(1100, 'right');
        const facings = new Set<string>();
        const seconds = sideTime(TANK, fish, 30);
        expect(seconds).toBeCloseTo((TANK.right + 30 - 1100) / (fish.speed * EXIT_RUSH), 9);
        run(world, seconds + 1, () => facings.add(fish.facing));
        expect([...facings]).toEqual(['right']);
        expect(isOut(world, fish)).toBe(true);
        expect(fish.x).toBeGreaterThan(TANK.right + 30);
    });

    it('turns round first when it faces away from the nearer wall, then swims out past it', () => {
        const { world, fish } = leaving(200, 'right');
        run(world, 0.1);
        expect(fish.turn).toBeDefined();
        // A U-turn takes a few seconds, at rest at its end
        run(world, sideTime(TANK, fish, 30) + 5);
        expect(fish.facing).toBe('left');
        expect(isOut(world, fish)).toBe(true);
        expect(fish.x + fish.width).toBeLessThan(TANK.left - 30);
    });

    it('is out only once nothing of it shows: whole, past the wall by as far as its way out said', () => {
        const { world, fish } = leaving(1100, 'right');
        fish.x = TANK.right + 29;
        expect(isOut(world, fish)).toBe(false);
        fish.x = TANK.right + 31;
        expect(isOut(world, fish)).toBe(true);
        // A fish staying is never out, wherever it is
        const other = addFish(world, { id: 'b', width: 80, height: 18, count: 8, depth: 1 });
        other.x = TANK.right + 200;
        expect(isOut(world, other)).toBe(false);
    });

    it('is not startled by a tap, and goes for no crumb on its way', () => {
        const { world, fish } = leaving(1100, 'right');
        fish.eating.hunger = 1;
        tap(world, fish.x + fish.width / 2, fish.y);
        expect(fish.dash).toBe(0);
        expect(fish.facing).toBe('right');
        scatter(world, fish.x + 100);
        // At every step: once the crumbs are gone, a fish that ate shows nothing of it
        let ate = false;
        run(world, 6, () => (ate ||= fish.eating.meal !== undefined || fish.eating.gulp > 0));
        expect(ate).toBe(false);
    });

    it('goes out at once, its dash dropped, never pausing, roaming or hopping on its way', () => {
        const world = createWorld(1, TANK);
        // A fish that roams and pauses often, near the right wall, facing it, startled
        const swim = {
            ...PLAIN_SWIM,
            path: { ...PLAIN_SWIM.path, style: 'roams', climb: 0.5 },
            moves: { kinds: ['pause'], every: 0.2 }
        } satisfies Swim;
        const fish = addFish(world, {
            personality: { ...plain(), swim },
            id: 'a',
            width: 80,
            height: 18,
            count: 8,
            depth: 1
        });
        Object.assign(fish, { x: 1000, facing: 'right', dash: 1 });
        fish.roam.next = 0;
        fish.move.next = 0;
        const lane = fish.lane;
        leaveBy(world, fish, { way: 'side', beyond: 30 });
        expect(fish.dash).toBe(0);
        run(world, sideTime(TANK, fish, 30), () => {
            expect(fish.move.now).toBeUndefined();
            expect(fish.lane).toBe(lane);
        });
        expect(isOut(world, fish)).toBe(true);
    });

    it('still coming in past the wall nearer to it, turns back at once, unseen, and swims out', () => {
        const world = createWorld(1, TANK);
        const from: Launch = { way: 'in', middle: 400, facing: 'right', beyond: 30, after: 1 };
        const fish = addFish(world, { personality: plain(), id: 'a', width: 80, height: 18, count: 8, depth: 1 }, from);
        leaveBy(world, fish, { way: 'side', beyond: 30 });
        expect(fish).toMatchObject({ facing: 'left', turn: undefined });
        let inside = false;
        run(world, 2, () => (inside ||= fish.x + fish.width > TANK.left));
        expect(inside).toBe(false);
        expect(isOut(world, fish)).toBe(true);
    });

    it('lets go of the crumb it went for', () => {
        const { world, fish } = cruising();
        fish.eating.hunger = 1;
        scatter(world, fish.x + 60);
        run(world, 6, () => {
            if (fish.eating.meal !== undefined && !fish.exit) leaveBy(world, fish, { way: 'side', beyond: 30 });
        });
        expect(fish.exit).toBeDefined();
        expect(fish.eating.meal).toBeUndefined();
    });
});

describe('a fish leaving up or down', () => {
    it('goes up from its line to just under the surface in the time asked for, faster and faster, its nose up', () => {
        const { world, fish } = cruising();
        const line = fish.y;
        leaveBy(world, fish, { way: 'up', took: 2, nose: 20 });
        const heights: number[] = [];
        run(world, 2, () => heights.push(fish.y));
        const rises = heights.slice(1).map((y, i) => heights[i]! - y);
        expect(rises.at(-10)!).toBeGreaterThan(rises[10]!);
        expect(fish.y).toBeLessThan(line - 200);
        expect(fish.y).toBeGreaterThanOrEqual(TANK.surface);
        expect(fish.pitch).toBeCloseTo(20, 0);
    });

    it('goes down to the floor, its nose down', () => {
        const { world, fish } = cruising();
        leaveBy(world, fish, { way: 'down', took: 2, nose: 15 });
        run(world, 2);
        expect(Math.abs(fish.y - TANK.bottom)).toBeLessThanOrEqual(2 * fish.bob + 1);
        expect(fish.pitch).toBeCloseTo(-15, 0);
    });

    it('turns round at a wall rather than press against it as it goes up', () => {
        const { world, fish } = cruising();
        Object.assign(fish, { x: TANK.right - fish.width - 2, facing: 'right' });
        leaveBy(world, fish, { way: 'up', took: 2.6, nose: 20 });
        run(world, 1);
        expect(fish.turn !== undefined || fish.facing === 'left').toBe(true);
    });

    it('still diving in, goes down to the floor, not past it by what the dive had left', () => {
        const world = createWorld(1, TANK);
        const from: Launch = { way: 'dive', middle: 300, facing: 'right', across: 0.3, took: 2, nose: 30, bubbles: 0 };
        const fish = addFish(world, { personality: plain(), id: 'a', width: 80, height: 18, count: 8, depth: 1 }, from);
        run(world, 0.2);
        leaveBy(world, fish, { way: 'down', took: 2, nose: 15 });
        run(world, 2);
        expect(fish.y).toBeLessThanOrEqual(TANK.bottom + 2 * fish.bob + 1);
    });

    it('fading where it swims, swims on as ever', () => {
        const a = cruising();
        const b = cruising();
        leaveBy(b.world, b.fish, { way: 'fade' });
        run(a.world, 3);
        run(b.world, 3);
        expect(b.fish.exit).toBeUndefined();
        expect(b.fish.x).toBe(a.fish.x);
    });
});
