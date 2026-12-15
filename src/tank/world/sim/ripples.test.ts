import { describe, expect, it } from 'vitest';
import { TANK, run } from './fixture.ts';
import { ripple } from './ripples.ts';
import { createWorld } from './world.ts';

describe('the water', () => {
    it('keeps the last 8 ripples, each for 3.5 seconds', () => {
        const world = createWorld(1, TANK);
        for (let i = 0; i < 10; i++) ripple(world, i * 50, 300);
        expect(world.ripples.map((ring) => ring.x)).toEqual([100, 150, 200, 250, 300, 350, 400, 450]);
        run(world, 3.4);
        expect(world.ripples).toHaveLength(8);
        run(world, 0.2);
        expect(world.ripples).toEqual([]);
    });
});
