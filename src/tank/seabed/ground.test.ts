import { describe, expect, it } from 'vitest';
import { seeded } from '../sim.ts';
import { createGround } from './ground.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const COLS = 213;

/** A floor's sand: how high it lies on average, and how far its highest and lowest columns are apart. */
function sandOf(seed: number) {
    const { level } = createGround(COLS, 24, seeded(seed));
    const mean = level.reduce((sum, height) => sum + height, 0) / level.length;
    return { level, mean, relief: Math.max(...level) - Math.min(...level) };
}

describe('createGround', () => {
    it('keeps the sand above the grid’s foot and low in the water', () => {
        for (const seed of SEEDS)
            for (const height of sandOf(seed).level) {
                expect(height).toBeGreaterThanOrEqual(1);
                expect(height).toBeLessThanOrEqual(7);
            }
    });

    it('lies higher on one floor than another, flat on some and in deep relief on others', () => {
        const floors = SEEDS.map(sandOf);
        const means = floors.map(({ mean }) => mean);
        expect(Math.max(...means) - Math.min(...means)).toBeGreaterThan(2);
        expect(floors.some(({ relief }) => relief < 1.2)).toBe(true);
        expect(floors.some(({ relief }) => relief > 3.5)).toBe(true);
    });

    it('draws the same sand from the same seed', () => {
        expect(createGround(COLS, 24, seeded(7)).level).toEqual(createGround(COLS, 24, seeded(7)).level);
    });

    it('levels the sand under what stands on it, easing back to the dunes either side', () => {
        const ground = createGround(COLS, 24, seeded(3));
        const before = [...ground.level];
        ground.settle(100, 6);
        const row = ground.surface(100);
        for (let x = 100; x < 106; x++) expect(ground.level[x]).toBe(row);
        expect(ground.level.slice(0, 90)).toEqual(before.slice(0, 90));
        expect(ground.level.slice(115)).toEqual(before.slice(115));
    });
});
