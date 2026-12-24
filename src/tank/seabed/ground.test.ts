import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import type { Cell } from './grid.ts';
import { BUDGET } from './budget.ts';
import { createGround } from './ground.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const COLS = 213;
const GRAINS = BUDGET.wide.grains.sand;

/** A floor's sand: how high it lies on average, and how far its highest and lowest columns are apart. */
function sandOf(seed: number) {
    const { level } = createGround(COLS, 24, seeded(seed), GRAINS);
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
        expect(createGround(COLS, 24, seeded(7), GRAINS).level).toEqual(
            createGround(COLS, 24, seeded(7), GRAINS).level
        );
    });

    it('levels the sand under what stands on it, easing back to the dunes either side', () => {
        const ground = createGround(COLS, 24, seeded(3), GRAINS);
        const before = [...ground.level];
        ground.settle(100, 6);
        const row = ground.surface(100);
        for (let x = 100; x < 106; x++) expect(ground.level[x]).toBe(row);
        expect(ground.level.slice(0, 90)).toEqual(before.slice(0, 90));
        expect(ground.level.slice(115)).toEqual(before.slice(115));
    });

    it('stamps a piece over the sand line, leaving the sand under it, but for a piece buried in it', () => {
        const ground = createGround(COLS, 24, seeded(3), GRAINS);
        ground.settle(100, 3);
        const line = ground.surface(100);
        const shell: Cell = { ch: '@', cls: 'shell' };
        const cellAt = (row: number, col: number) => ground.grid[24 - 1 - row]![col];
        // Two rows standing on the line: the lower one keeps to the sand's line, the upper one shows
        ground.stamp(
            [
                [shell, shell, shell],
                [shell, shell, shell]
            ],
            100,
            line - 1
        );
        expect(cellAt(line, 101)).toEqual(shell);
        expect(cellAt(line - 1, 101)).not.toEqual(shell);
        expect(ground.highest(100, 3)).toBe(line);
        ground.stamp([[shell]], 101, line - 2, true);
        expect(cellAt(line - 2, 101)).toEqual(shell);
    });

    it('lets the water in a piece leave the sand line, and counts the highest thing drawn over a span', () => {
        const ground = createGround(COLS, 24, seeded(3), GRAINS);
        ground.settle(60, 3);
        const line = ground.surface(60);
        const sand = ground.grid[24 - 1 - line]![61];
        const water: Cell = { ch: ' ', cls: '' };
        const rock: Cell = { ch: '#', cls: 'rock' };
        ground.stamp([[rock, water, rock]], 60, line);
        expect(ground.grid[24 - 1 - line]![61]).toEqual(sand);
        ground.stamp([[rock], [rock], [rock]], 62, line);
        expect(ground.highest(55, 6)).toBe(line);
        expect(ground.highest(55, 8)).toBe(line + 2);
    });

    it('counts what is drawn apart from the grid as the highest thing over its span, and leaves the grid as it is', () => {
        const ground = createGround(COLS, 24, seeded(3), GRAINS);
        const before = ground.grid.map((line) => [...line]);
        const line = ground.surface(60);
        ground.cover(60, 3, line + 5);
        expect(ground.highest(60, 1)).toBe(line + 5);
        expect(ground.highest(62, 1)).toBe(line + 5);
        expect(ground.highest(63, 1)).toBeLessThan(line + 5);
        // Lower than what is there, or past the floor's side: nothing changes
        ground.cover(60, 3, line);
        ground.cover(COLS - 1, 4, line + 5);
        expect(ground.highest(61, 1)).toBe(line + 5);
        expect(ground.grid).toEqual(before);
    });
});
