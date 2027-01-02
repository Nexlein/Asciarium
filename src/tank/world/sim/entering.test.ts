import { describe, expect, it } from 'vitest';
import { addFish } from './entering.ts';
import type { Launch } from './entering.ts';
import { TANK, plain, run, strokes } from './fixture.ts';
import { STEP, inSight } from './place.ts';
import { tap } from './frights.ts';
import { hold, release } from './swim.ts';
import type { Depth, Swimmer, Tank, World } from './types.ts';
import { advance, createWorld, resize, settleWorld } from './world.ts';

describe('a fish', () => {
    it('takes the emptiest stretch of water: ten fish spread over the whole height', () => {
        const world = createWorld(2, TANK);
        for (let i = 0; i < 10; i++) addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 1 });
        const gaps: number[] = [];
        let previous = TANK.top;
        for (const line of [...world.fish.map((fish) => fish.line).toSorted((a, b) => a - b), TANK.bottom]) {
            gaps.push(line - previous);
            previous = line;
        }
        expect(Math.max(...gaps)).toBeLessThanOrEqual((TANK.bottom - TANK.top) / 5);
    });

    it('starts clear of the others where the tank has room: no two texts cross, on any plane', () => {
        // Font sizes of a wide screen, far to near: a fish's height (FISH_SIZE in fish-sizes.ts)
        const heights = [14, 18, 23] as const;
        for (const seed of [1, 2, 3, 4, 5]) {
            const world = createWorld(seed, TANK);
            for (let i = 0; i < 24; i++) {
                const depth = (i % 3) as Depth;
                addFish(world, { id: `f${i}`, width: 60 + ((i * 37) % 140), height: heights[depth], count: 8, depth });
            }
            const crossing: string[] = [];
            for (const [i, a] of world.fish.entries())
                for (const b of world.fish.slice(i + 1)) {
                    const level = a.y < b.y + heights[b.depth] && b.y < a.y + heights[a.depth];
                    const across = a.x < b.x + b.width && b.x < a.x + a.width;
                    if (level && across) crossing.push(`seed ${seed}: ${a.id} and ${b.id}`);
                }
            expect(crossing).toEqual([]);
        }
    });

    it('starts under the height asked for, spread out there, or at the lowest where no water is left', () => {
        const world = createWorld(3, TANK);
        const middle = (TANK.top + TANK.bottom) / 2;
        const size = { width: 80, height: 18, count: 8, depth: 1 } as const;
        for (let i = 0; i < 12; i++) addFish(world, { id: `f${i}`, highest: middle, ...size });
        for (const fish of world.fish) expect(fish.line + fish.height / 2).toBeGreaterThanOrEqual(middle - 1e-6);
        expect(new Set(world.fish.map(({ line }) => Math.round(line))).size).toBe(12);
        const deep = addFish(world, { id: 'deep', highest: TANK.bottom + 500, ...size });
        expect(deep.lane).toBe(1);
        // Let in somewhere, it goes where its way says
        const way = { way: 'at', middle: TANK.top + 30, facing: 'right', nose: 300, speed: 0 } as const;
        expect(addFish(world, { id: 'in', highest: middle, ...size }, way).line).toBeLessThan(middle);
    });

    it('starts whole between the walls, even where fish crowd a narrow tank', () => {
        const narrow: Tank = { left: 40, right: 300, top: 120, bottom: 700, surface: 30 };
        const world = createWorld(5, narrow);
        const out: string[] = [];
        for (let i = 0; i < 30; i++) {
            const { id, x, width } = addFish(world, { id: `f${i}`, width: 80, height: 18, count: 8, depth: 1 });
            if (x < narrow.left || x + width > narrow.right) out.push(`${id} at ${x}`);
        }
        expect(out).toEqual([]);
    });
});

/** A plain fish let into a world of its own, `from` the maker; the world too. */
function letIn(from: Launch): { world: World; fish: Swimmer } {
    const world = createWorld(1, TANK);
    const fish = addFish(world, { id: 'a', personality: plain(), width: 80, height: 18, count: 8, depth: 1 }, from);
    return { world, fish };
}

/** A point the maker's preview swam to, its nose at 300 and its middle at 400, facing right; at rest. */
const AT = { way: 'at', nose: 300, middle: 400, facing: 'right', speed: 0 } as const;

describe('a fish let in where the preview swam it', () => {
    it('starts with its nose there, its middle at that height, where its bob has it now, facing that way', () => {
        const { fish } = letIn(AT);
        expect(fish.x).toBe(300 - 80);
        expect(fish.y + fish.height / 2).toBeCloseTo(400, 9);
        expect(fish.facing).toBe('right');
        // Facing left, its nose is its left edge
        expect(letIn({ ...AT, facing: 'left' }).fish.x).toBe(300);
    });

    it('let go outside the water, starts at its nearest edge, whole', () => {
        const { fish } = letIn({ ...AT, nose: 5000, middle: 10 });
        expect(fish.x).toBe(TANK.right - fish.width);
        expect(fish.y).toBeGreaterThanOrEqual(TANK.top);
        expect(fish.y).toBeLessThanOrEqual(TANK.top + 2 * fish.bob);
    });

    it('starts at rest and speeds up step by step to its cruise in under a second, with no jump', () => {
        const { world, fish } = letIn(AT);
        const starting = strokes(world, fish, 0.7);
        expect(starting[0]?.across).toBeLessThan(fish.speed * STEP * 0.1);
        for (let i = 1; i < starting.length; i++)
            expect(starting[i]?.across).toBeGreaterThanOrEqual(starting[i - 1]?.across ?? 0);
        expect(starting.at(-1)?.across).toBeCloseTo(fish.speed * STEP, 9);
        for (const { down } of starting) expect(down).toBeLessThanOrEqual(1);
    });

    it('swims on as fast as the preview swam there, its cruise at most', () => {
        // A plain fish on the middle plane cruises at 28 × 0.85 pixels a second
        expect(letIn({ ...AT, speed: 11.9 }).fish.going).toBeCloseTo(0.5, 9);
        expect(letIn({ ...AT, speed: 500 }).fish.going).toBe(1);
    });
});

/** Coming in past the left wall, so facing right, at 400 down: 30 pixels and a second of its swim beyond the wall. */
const IN = { way: 'in', middle: 400, facing: 'right', beyond: 30, after: 1 } as const;

describe('a fish let in past a wall', () => {
    it('starts out of sight beyond the wall behind it, cruising, its middle at the height asked for', () => {
        const { fish } = letIn(IN);
        expect(fish.x + fish.width).toBeCloseTo(TANK.left - 30 - fish.speed, 9);
        expect(fish.y + fish.height / 2).toBeCloseTo(400, 9);
        expect(fish.going).toBe(1);
        const right = letIn({ ...IN, facing: 'left' }).fish;
        expect(right.x).toBeCloseTo(TANK.right + 30 + right.speed, 9);
    });

    it('comes in at its cruise and swims on, the wall behind it, turning round nowhere on its way in', () => {
        const { world, fish } = letIn(IN);
        const path: number[] = [];
        run(world, 7, () => path.push(fish.x));
        expect(fish.facing).toBe('right');
        expect(fish.turn).toBeUndefined();
        for (let i = 1; i < path.length; i++) expect(path[i]).toBeGreaterThan(path[i - 1]!);
        // Its right edge reaches the wall after the second asked for and the 30 pixels, at cruise
        const reached = path.findIndex((x) => x + fish.width >= TANK.left);
        expect(reached * STEP).toBeCloseTo(1 + 30 / fish.speed, 1);
        expect(fish.x).toBeGreaterThan(TANK.left);
    });

    it('is not startled by a tap it cannot see', () => {
        const { world, fish } = letIn(IN);
        tap(world, TANK.left, fish.y);
        expect([fish.facing, fish.dash]).toEqual(['right', 0]);
    });

    it.each(['right', 'left'] as const)(
        'looked at, facing %s, swims in all the same, then brakes in sight',
        (facing) => {
            const { world, fish } = letIn({ ...IN, facing });
            hold(world, 'a');
            run(world, 10);
            expect(inSight(world, fish)).toBe(true);
            // Stopped just inside the wall it came past, facing the tank, whole in sight
            const inside = facing === 'right' ? fish.x - TANK.left : TANK.right - fish.width - fish.x;
            expect(inside).toBeLessThan(10);
            expect([fish.facing, fish.turn, fish.going]).toEqual([facing, undefined, 0]);
            const { x } = fish;
            run(world, 5);
            expect(fish.x).toBe(x);
            release(world, 'a');
            run(world, 3);
            expect(Math.abs(fish.x - x)).toBeGreaterThan(20);
        }
    );

    it('looked at, then the tank held still, is in at once, and stays held where it is once it runs again', () => {
        const { world, fish } = letIn(IN);
        hold(world, 'a');
        settleWorld(world);
        expect(fish.x).toBe(TANK.left);
        run(world, 5);
        expect(fish.going).toBe(0);
        expect(fish.x - TANK.left).toBeLessThan(10);
    });

    it('stays as far out when the tank is resized meanwhile', () => {
        const { world, fish } = letIn(IN);
        const out = TANK.left - fish.x;
        resize(world, { ...TANK, right: 900 });
        expect(TANK.left - fish.x).toBeCloseTo(out, 9);
        const right = letIn({ ...IN, facing: 'left' });
        const beyond = right.fish.x - (TANK.right - 80);
        resize(right.world, { ...TANK, right: 900 });
        expect(right.fish.x - (900 - 80)).toBeCloseTo(beyond, 9);
    });

    it('held still, comes in at once, at the wall', () => {
        const { world, fish } = letIn(IN);
        settleWorld(world);
        expect(fish.x).toBe(TANK.left);
    });
});

/** Diving in a fifth of the way across from the left wall, facing right, down to 400, in 1.5 seconds, its nose down 30
 * degrees, 4 bubbles rising. */
const DIVE = { way: 'dive', middle: 400, facing: 'right', across: 0.2, took: 1.5, nose: 30, bubbles: 4 } as const;

describe('a fish let in from the surface', () => {
    it('starts just under the surface, nose down, a ring on the water above it and bubbles where it went in', () => {
        const { world, fish } = letIn(DIVE);
        expect(fish.x).toBeCloseTo(TANK.left + 0.2 * (TANK.right - 80 - TANK.left), 9);
        // A quarter of its line's height under the surface
        expect(fish.y).toBeCloseTo(TANK.surface + 18 * 0.25, 9);
        expect(fish.pitch).toBe(-30);
        expect(world.ripples).toEqual([expect.objectContaining({ x: fish.x + 40, y: TANK.surface, t0: 0 })]);
        expect(world.bubbles).toHaveLength(4);
        for (const bubble of world.bubbles) expect(bubble.x).toBe(fish.x + 40);
        // Facing left, as far from the right wall
        expect(letIn({ ...DIVE, facing: 'left' }).fish.x).toBeCloseTo(
            TANK.right - 80 - 0.2 * (TANK.right - 80 - TANK.left),
            9
        );
    });

    it('goes down fast, then levels out on its line in the time asked for, its nose coming up level as it does', () => {
        const { world, fish } = letIn(DIVE);
        const depths: number[] = [];
        const noses: number[] = [];
        run(world, 1.5, () => {
            depths.push(fish.y);
            noses.push(fish.pitch);
        });
        expect(fish.dive).toBeUndefined();
        // On its line, bobbing about it
        expect(Math.abs(fish.y + fish.height / 2 - 400)).toBeLessThanOrEqual(2 * fish.bob);
        // Over half its fall by a third of the dive (launch.ts), its bob aside
        const fall = 400 - 9 - (TANK.surface + 18 * 0.25);
        expect(depths[Math.floor(0.5 / STEP)]! - depths[0]!).toBeGreaterThan(fall / 2);
        for (let i = 1; i < noses.length; i++) expect(noses[i]).toBeGreaterThanOrEqual(noses[i - 1]!);
        expect(noses.at(-1)).toBeCloseTo(0, 6);
        expect(fish.turn).toBeUndefined();
    });

    it('held, waits where it is in its dive, and goes on once let go', () => {
        const { world, fish } = letIn(DIVE);
        run(world, 0.3);
        hold(world, 'a');
        const { time } = fish.dive!;
        run(world, 1);
        expect(fish.dive?.time).toBe(time);
        release(world, 'a');
        run(world, 1.5);
        expect(fish.dive).toBeUndefined();
    });

    it('held still, is on its line at once, level', () => {
        const { world, fish } = letIn(DIVE);
        settleWorld(world);
        expect([fish.dive, fish.pitch]).toEqual([undefined, 0]);
        expect(fish.y + fish.height / 2).toBeCloseTo(400, 6);
    });
});

/** A fall from the sky, 200 pixels above where a dive starts, splashing in after 0.8 seconds, then diving as DIVE. */
const FALL = { ...DIVE, way: 'fall', height: 200, fell: 0.8 } as const;

describe('a fish let in from the sky', () => {
    it('starts as high above where a dive starts, nose down, no ring on the water yet', () => {
        const { world, fish } = letIn(FALL);
        expect(fish.x).toBe(letIn(DIVE).fish.x);
        expect(fish.y).toBeCloseTo(TANK.surface + 18 * 0.25 - 200, 9);
        expect(fish.pitch).toBe(-30);
        expect([world.ripples, world.bubbles]).toEqual([[], []]);
    });

    it('falls faster and faster, splashes in on time, a ring and bubbles where it went in, then dives', () => {
        const { world, fish } = letIn(FALL);
        const heights = [fish.y];
        while (world.ripples.length === 0) {
            advance(world, STEP);
            heights.push(fish.y);
        }
        // Splashed in on the step its 0.8 seconds ran out, give or take the steps' rounding
        expect(Math.abs(world.t - 0.8)).toBeLessThanOrEqual(STEP * 1.01);
        const drops = heights.slice(1, -1).map((y, i) => y - heights[i]!);
        for (let i = 1; i < drops.length; i++) expect(drops[i]).toBeGreaterThan(drops[i - 1]!);
        expect(world.ripples).toEqual([expect.objectContaining({ x: fish.x + 40, y: TANK.surface, t0: world.t })]);
        expect(world.bubbles).toHaveLength(4);
        expect(fish.dive?.fall).toBeUndefined();
        // Just under the surface, where a dive starts, its bob aside
        expect(Math.abs(fish.y - (TANK.surface + 18 * 0.25))).toBeLessThanOrEqual(2 * fish.bob);
        run(world, 1.5);
        expect(fish.dive).toBeUndefined();
        expect(Math.abs(fish.y + fish.height / 2 - 400)).toBeLessThanOrEqual(2 * fish.bob);
    });

    it('held, waits in the air, and falls on once let go', () => {
        const { world, fish } = letIn(FALL);
        run(world, 0.3);
        hold(world, 'a');
        const { time } = fish.dive!.fall!;
        run(world, 1);
        expect(fish.dive?.fall?.time).toBe(time);
        release(world, 'a');
        run(world, 2.5);
        expect(fish.dive).toBeUndefined();
    });

    it('held still, is on its line at once, level', () => {
        const { world, fish } = letIn(FALL);
        settleWorld(world);
        expect([fish.dive, fish.pitch]).toEqual([undefined, 0]);
        expect(fish.y + fish.height / 2).toBeCloseTo(400, 6);
    });
});

/** A rise from the floor, as across the tank as DIVE, in 2 seconds, its nose up as far as 20 degrees. */
const RISE = { way: 'rise', middle: 400, facing: 'right', across: 0.2, took: 2, nose: 20 } as const;

describe('a fish let in from the floor', () => {
    it('starts with its line on the bottom of the water, nose up, rising slower and slower up to its line', () => {
        const { world, fish } = letIn(RISE);
        expect(fish.x).toBe(letIn(DIVE).fish.x);
        expect(fish.y).toBeCloseTo(TANK.bottom, 9);
        expect(fish.pitch).toBe(20);
        const heights: number[] = [];
        run(world, 2, () => heights.push(fish.y));
        const rises = heights.slice(1).map((y, i) => heights[i]! - y);
        expect(rises[0]).toBeGreaterThan(rises.at(-10)!);
        expect(fish.dive).toBeUndefined();
        expect(Math.abs(fish.y + fish.height / 2 - 400)).toBeLessThanOrEqual(2 * fish.bob);
        expect(world.ripples).toEqual([]);
    });
});
