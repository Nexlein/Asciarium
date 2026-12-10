import { describe, expect, it } from 'vitest';
import { seeded } from '../sim.ts';
import { BUDGET } from './budget.ts';
import { composeSeabed } from './compose.ts';
import type { Seabed } from './compose.ts';

/** A wide screen's floor and a phone's, in columns. */
const WIDE = 148;
const PHONE = 46;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** Everything alive on a floor. */
function living(seabed: Seabed) {
    const { kelp, anemones, grass, plumes, clams, eyes, snails, seahorses } = seabed;
    return [...kelp, ...anemones, ...grass, ...plumes, ...clams, ...eyes, ...snails, ...seahorses];
}

/** How much stands on a floor: its scenes and its living things. */
function crowd(seabed: Seabed): number {
    return seabed.scenes.length + living(seabed).length;
}

/** How much stands on a floor, on average over the seeds. */
function averageCrowd(cols: number, screen: 'wide' | 'phone'): number {
    return SEEDS.reduce((sum, seed) => sum + crowd(composeSeabed(cols, screen, seeded(seed))), 0) / SEEDS.length;
}

/** The sand line's row at a column. */
const surface = (seabed: Seabed, col: number) => Math.floor(seabed.level[Math.max(0, Math.min(seabed.cols - 1, col))]!);

describe('composeSeabed', () => {
    it('draws the same floor from the same seed, and another from another', () => {
        expect(composeSeabed(WIDE, 'wide', seeded(5))).toEqual(composeSeabed(WIDE, 'wide', seeded(5)));
        expect(composeSeabed(WIDE, 'wide', seeded(5)).grid).not.toEqual(composeSeabed(WIDE, 'wide', seeded(6)).grid);
    });

    it('fills the width with an aligned grid, the sand under it, the far dunes and the footer’s sediment', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const) {
            const seabed = composeSeabed(cols, screen, seeded(1));
            expect(seabed.cols).toBe(cols);
            expect(seabed.grid.every((line) => line.length === cols)).toBe(true);
            expect(seabed.level).toHaveLength(cols);
            expect(seabed.back).toHaveLength(cols);
            expect(seabed.sediment.every((line) => line.length === cols)).toBe(true);
        }
    });

    it('keeps within the budget: its scenes, and how much moves', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const) {
            const budget = BUDGET[screen];
            for (const seed of SEEDS) {
                const seabed = composeSeabed(cols, screen, seeded(seed));
                // Those that would not fit are left out: never none
                expect(seabed.scenes.length).toBeGreaterThanOrEqual(1);
                expect(seabed.scenes.length).toBeLessThanOrEqual(budget.scenes.most);
                expect(living(seabed).filter((thing) => thing.moves).length).toBeLessThanOrEqual(budget.moving.most);
                for (const stalk of seabed.kelp) {
                    expect(stalk.height).toBeGreaterThanOrEqual(budget.kelp.height.least);
                    expect(stalk.height).toBeLessThanOrEqual(budget.kelp.height.most);
                }
            }
        }
    });

    it('lays its scenes side by side, apart, inside the floor or just past its sides', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const)
            for (const seed of SEEDS) {
                const { scenes } = composeSeabed(cols, screen, seeded(seed));
                // A phone's floor may be cut at its edges
                const { overhang } = BUDGET[screen];
                scenes.forEach(({ col, width }, i) => {
                    expect(col).toBeGreaterThanOrEqual(-overhang);
                    expect(col + width).toBeLessThanOrEqual(cols + overhang);
                    const next = scenes[i + 1];
                    if (next) expect(next.col).toBeGreaterThan(col + width);
                });
            }
    });

    it('keeps a phone’s floor lighter than a wide screen’s', () => {
        expect(averageCrowd(PHONE, 'phone')).toBeLessThan(averageCrowd(WIDE, 'wide') / 2);
    });

    it('stands what lives on the sand on its line, never in the water above it', () => {
        for (const seed of SEEDS) {
            const seabed = composeSeabed(WIDE, 'wide', seeded(seed));
            for (const thing of [...seabed.anemones, ...seabed.clams, ...seabed.snails])
                expect(thing.row, `seed ${seed}`).toBe(surface(seabed, thing.col));
            for (const tuft of seabed.grass) expect(tuft.row).toBeLessThanOrEqual(surface(seabed, tuft.col));
        }
    });

    it('has an anemone in sight for bubbles to rise from, on every floor', () => {
        for (const [cols, screen] of [
            [WIDE, 'wide'],
            [PHONE, 'phone']
        ] as const)
            for (const seed of SEEDS)
                expect(
                    composeSeabed(cols, screen, seeded(seed)).anemones.some(({ col }) => col >= 3 && col < cols - 3),
                    `${screen} ${seed}`
                ).toBe(true);
    });

    it('puts each worm’s plume on top of its tube', () => {
        for (const seed of SEEDS) {
            const seabed = composeSeabed(WIDE, 'wide', seeded(seed));
            for (const { col, row } of seabed.plumes) {
                const below = seabed.grid[seabed.grid.length - row]![col]!;
                expect(below.cls).toBe('worm');
            }
        }
    });

    it('colours every living piece, at a hue on the wheel', () => {
        for (const seed of SEEDS.slice(0, 10)) {
            const seabed = composeSeabed(WIDE, 'wide', seeded(seed));
            for (const cell of seabed.grid.flat())
                if (cell.cls.split(' ').includes('tint')) {
                    expect(cell.hue).toBeGreaterThanOrEqual(0);
                    expect(cell.hue).toBeLessThan(360);
                }
            for (const { hue } of [...seabed.anemones, ...seabed.plumes]) expect(hue).toBeLessThan(360);
        }
    });
});
