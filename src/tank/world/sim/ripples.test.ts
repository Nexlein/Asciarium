import { describe, expect, it } from 'vitest';
import { TANK, run } from './fixture.ts';
import { ripple } from './ripples.ts';
import { createWorld } from './world.ts';

describe('the water', () => {
    it('keeps the last 8 ripples, each for as long as it lasts', () => {
        const world = createWorld(1, TANK);
        for (let i = 0; i < 10; i++) ripple(world, i * 50, 300);
        expect(world.ripples.map((ring) => ring.x)).toEqual([100, 150, 200, 250, 300, 350, 400, 450]);
        const lives = world.ripples.map(({ life }) => life);
        run(world, Math.min(...lives) - 0.05);
        expect(world.ripples).toHaveLength(8);
        run(world, 0.1);
        expect(world.ripples.map(({ life }) => life)).toEqual(lives.filter((life) => life > world.t));
        run(world, Math.max(...lives) - Math.min(...lives));
        expect(world.ripples).toEqual([]);
    });

    it('draws each ring: how fast it spreads, how bright it starts, how long it lasts', () => {
        const rings = Array.from({ length: 300 }, (_, seed) => {
            const world = createWorld(seed, TANK);
            ripple(world, 700, 300);
            return world.ripples[0]!;
        });
        for (const [part, least, most] of [
            ['speed', 140, 230],
            ['light', 0.7, 1],
            ['life', 2.8, 4.2]
        ] as const) {
            const drawn = rings.map((ring) => ring[part]);
            expect(Math.min(...drawn), part).toBeGreaterThanOrEqual(least);
            expect(Math.max(...drawn), part).toBeLessThanOrEqual(most);
            expect(Math.max(...drawn) - Math.min(...drawn), part).toBeGreaterThan(0.9 * (most - least));
        }
    });

    it('draws a ring from a sequence of its own: a mouse over the water moves nothing else', () => {
        const [still, moving] = [createWorld(4, TANK), createWorld(4, TANK)];
        for (let i = 0; i < 5; i++) ripple(moving, 500, 300);
        for (const sequence of ['random', 'mindRandom', 'ventRandom'] as const)
            expect(moving[sequence](), sequence).toBe(still[sequence]());
    });
});
