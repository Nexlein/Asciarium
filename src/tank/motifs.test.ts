import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import { FITS, bead, bubble, bud, core, eyes, flower, plume, pop, shell, speck, star } from './motifs.ts';
import type { Rows } from './seabed/pixels.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

/** The motifs that stand in one character's place. */
const IN_A_COLUMN = { bead, star, flower, bud, shell, plume, speck } as const;

/** Whether rows are a drawing: all one width, of tone letters and clear pixels, something lit. */
function wellDrawn(rows: Rows): boolean {
    return (
        rows.length > 0 &&
        rows.every((row) => row.length === rows[0]!.length && /^[old.]+$/.test(row)) &&
        rows.some((row) => /[old]/.test(row))
    );
}

describe('pixel motifs', () => {
    it('draws each in a character’s place: tones only, as wide as a column holds, a row high at most', () => {
        for (const [name, make] of Object.entries(IN_A_COLUMN))
            for (const seed of SEEDS) {
                const rows = make(seeded(seed));
                expect(wellDrawn(rows), name).toBe(true);
                expect(rows[0]!.length, name).toBeLessThanOrEqual(FITS.across);
                expect(rows.length, name).toBeLessThanOrEqual(FITS.up);
            }
    });

    it('draws each from rules, in several variants', () => {
        for (const [name, make] of Object.entries(IN_A_COLUMN))
            expect(new Set(SEEDS.map((seed) => make(seeded(seed)).join('/'))).size, name).toBeGreaterThanOrEqual(2);
        for (const make of [bead, star, flower, plume])
            expect(new Set(SEEDS.map((seed) => make(seeded(seed)).join('/'))).size).toBeGreaterThanOrEqual(4);
    });

    it('draws an anemone’s core wider than a bead, to cover its tentacles’ feet', () => {
        for (const seed of SEEDS) {
            const rows = core(seeded(seed));
            expect(wellDrawn(rows)).toBe(true);
            expect(rows[0]!.length).toBeGreaterThanOrEqual(4);
            // As tall as the core character's ink, 12 of the anemone's 15 pixels, from its tentacles' feet to the sand
            expect(rows).toHaveLength(6);
        }
    });

    it('draws eyes across the characters they take, open lit, shut a dark line at their foot', () => {
        for (const seed of SEEDS) {
            const { open, shut } = eyes(seeded(seed), 2);
            expect(wellDrawn(open) && wellDrawn(shut)).toBe(true);
            expect(open[0]!.length).toBeLessThanOrEqual(2 * FITS.across);
            expect(shut).toHaveLength(open.length);
            expect(shut[0]!.length).toBe(open[0]!.length);
            expect(open.join('')).toContain('l');
            expect(shut.at(-1)).toMatch(/^d+\.+d+$/);
        }
    });

    it('draws a bubble round, a pixel at first, its rim wider as it grows, lit at its top left', () => {
        expect(bubble(0)).toEqual(['o']);
        for (const radius of [1, 2, 3]) {
            const rows = bubble(radius);
            expect(wellDrawn(rows)).toBe(true);
            expect(rows).toHaveLength(2 * radius + 1);
            // Round: the same turned a quarter, light aside
            const plain = rows.map((row) => row.replaceAll('l', 'o'));
            const turned = plain.map((_, x) => plain.map((row) => row[x]).join(''));
            expect(turned).toEqual(plain);
            // Open in its middle, lit only above and left of it
            expect(rows[radius]![radius]).toBe('.');
            rows.forEach((row, y) =>
                Array.from(row).forEach((ch, x) => {
                    if (ch === 'l') expect(x < radius && y < radius).toBe(true);
                })
            );
        }
    });

    it('pops into sparks round where the bubble was, straight or slanted', () => {
        const pops = new Set(SEEDS.map((seed) => pop(seeded(seed)).join('/')));
        expect(pops.size).toBe(2);
        for (const drawn of pops) {
            const rows = drawn.split('/');
            expect(wellDrawn(rows)).toBe(true);
            expect(rows[2]![2]).toBe('.');
        }
    });
});
