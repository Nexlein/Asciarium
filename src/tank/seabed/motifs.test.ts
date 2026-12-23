import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Rows } from '../pixel-art/rows.ts';
import { FITS } from './grid.ts';
import { bead, bud, eyes, flower, plume, shell, star } from './motifs.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

/** The motifs that stand in one character's place. */
const IN_A_COLUMN = {
    bead,
    star,
    flower,
    bud,
    shell,
    plume: (random: Random) => plume(random).open
} as const;

/** How many pixels of a star stand round its lit heart: its arms. */
function armsOf(rows: Rows): number {
    return rows.join('').replaceAll(/[.l]/g, '').length;
}

describe('the seabed’s pixel motifs', () => {
    it('draws each in a character’s place: tones only, as wide as a column holds, a row high at most', () => {
        for (const [name, make] of Object.entries(IN_A_COLUMN))
            for (const seed of SEEDS) {
                const rows = make(seeded(seed));
                expect(isDrawing(rows), name).toBe(true);
                expect(rows[0]!.length, name).toBeLessThanOrEqual(FITS.across);
                expect(rows.length, name).toBeLessThanOrEqual(FITS.up);
            }
    });

    it('draws each from rules, in several variants', () => {
        for (const [name, make] of Object.entries(IN_A_COLUMN))
            expect(new Set(SEEDS.map((seed) => make(seeded(seed)).join('/'))).size, name).toBeGreaterThanOrEqual(2);
        for (const make of [bead, star, flower, IN_A_COLUMN.plume])
            expect(new Set(SEEDS.map((seed) => make(seeded(seed)).join('/'))).size).toBeGreaterThanOrEqual(4);
    });

    it('draws a star with three arms at least round its lit heart', () => {
        const arms = SEEDS.map((seed) => armsOf(star(seeded(seed))));
        expect(Math.min(...arms)).toBeGreaterThanOrEqual(3);
        expect(new Set(arms).size).toBeGreaterThan(2);
    });

    it('draws a plume drawn in as only its foot, where it stood: as large, the rest clear', () => {
        for (const seed of SEEDS) {
            const { open, shut } = plume(seeded(seed));
            expect(shut).toHaveLength(open.length);
            expect(shut.at(-1)).toBe(open.at(-1));
            expect(shut.slice(0, -1).join('')).toMatch(/^\.+$/);
        }
    });

    it('draws eyes across the two characters they take, open lit, shut a dark line at their foot', () => {
        for (const seed of SEEDS) {
            const { open, shut } = eyes(seeded(seed));
            expect(isDrawing(open) && isDrawing(shut)).toBe(true);
            expect(open[0]!.length).toBeLessThanOrEqual(2 * FITS.across);
            expect(shut).toHaveLength(open.length);
            expect(shut[0]!.length).toBe(open[0]!.length);
            expect(open.join('')).toContain('l');
            expect(shut.at(-1)).toMatch(/^d+\.+d+$/);
        }
    });
});
