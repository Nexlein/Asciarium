import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { art, widthOf } from './grid.ts';
import { tubeShape, tubes } from './pieces.ts';
import { cellsOf, dress } from './pixels.ts';
import type { Rows } from '../pixel-rows.ts';
import type { Figure } from './pixels.ts';
import { core, countOf, mixedWith, starFigure, tentacle, tubeFigure, withMotifs } from './twins.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const DOT = ['o'];

/** The hues a figure is drawn in, dressed `times` over: the last number of each of its palette's oklch colours. */
function huesOf(figure: Figure, times: number): number[] {
    return Array.from({ length: times }, (_, i) =>
        Object.values(dress(figure, seeded(i + 1)).palette).map((colour) => Number(/([\d.]+)\)$/.exec(colour)![1]))
    ).flat();
}

/** A starfish's arms: the pixels of its body near its furthest from its lit heart, in clusters 25 degrees apart or
 * more; and how far that furthest is. */
function armsOf(rows: Rows): { arms: number; reach: number } {
    const y0 = rows.findIndex((row) => row.includes('l'));
    const x0 = rows[y0]!.indexOf('l');
    const body = rows.flatMap((row, y) =>
        Array.from(row).flatMap((letter, x) => (letter === 's' ? [{ x: x - x0, y: y - y0 }] : []))
    );
    const reach = Math.max(...body.map(({ x, y }) => Math.hypot(x, y)));
    const angles = body
        .filter(({ x, y }) => Math.hypot(x, y) >= reach - Math.SQRT2)
        .map(({ x, y }) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)
        .toSorted((a, b) => a - b);
    const gaps = angles.map((angle, i) => (i === 0 ? angle + 360 - angles.at(-1)! : angle - angles[i - 1]!));
    return { arms: gaps.filter((gap) => gap >= 25).length, reach };
}

describe('the seabed’s twins', () => {
    it('draws a mixed piece’s cells of one class as motifs where its parts say, the others as they were', () => {
        const sprite = art('*|*\n|*|', (ch) => (ch === '*' ? 'bloom tint' : 'stem'));
        expect(countOf(sprite, 'bloom')).toBe(3);
        const mixed = withMotifs(sprite, 'bloom', DOT, [true, false, true]);
        expect(mixed[0]![0]!.motif).toEqual(DOT);
        expect(mixed[0]![2]!.motif).toBeUndefined();
        expect(mixed[1]![1]!.motif).toEqual(DOT);
        // The characters and their classes stay: a motif takes its character's place and colour
        expect(mixed.map((line) => line.map(({ ch, cls }) => ch + cls))).toEqual(
            sprite.map((line) => line.map(({ ch, cls }) => ch + cls))
        );
        for (const seed of SEEDS)
            expect(
                mixedWith(sprite, 'bloom', DOT, seeded(seed))
                    .flat()
                    .some(({ motif }) => motif)
            ).toBe(true);
    });

    it('draws a starfish in pixels: five arms round its heart, of drawn lengths and turns, in its hue', () => {
        const stars = SEEDS.map((seed) => starFigure(seeded(seed), 200));
        for (const figure of stars) {
            // Five; on arms three pixels long, the thick foot of one may reach as far as a tip
            const { arms, reach } = armsOf(figure.poses[0]);
            if (reach >= 4) expect(arms).toBe(5);
            else expect(arms === 5 || arms === 6).toBe(true);
            for (const hue of huesOf(figure, 10)) expect(Math.abs(hue - 200)).toBeLessThanOrEqual(10);
        }
        expect(new Set(stars.map(({ poses }) => poses[0].join('/'))).size).toBeGreaterThanOrEqual(20);
    });

    it('draws sponge tubes in pixels from their shape, in no more columns than their characters take', () => {
        for (const seed of SEEDS)
            for (const size of [0, 0.5, 1]) {
                const shape = tubeShape(seeded(seed), size);
                const figure = tubeFigure(shape, 120);
                const chars = tubes(seeded(seed), size);
                expect(cellsOf(figure, 7).cols).toBeLessThanOrEqual(widthOf(chars));
                expect(cellsOf(figure, 7).cols).toBeGreaterThanOrEqual(widthOf(chars) - 1);
                expect(cellsOf(figure, 7).rows).toBeLessThanOrEqual(chars.length + 1);
                // Their mouths dark, their rims lit, their walls; in the piece's hue
                const drawing = figure.poses[0].join('');
                for (const letter of ['d', 'l', 's', 'o']) expect(drawing).toContain(letter);
                for (const hue of huesOf(figure, 3)) expect(Math.abs(hue - 120)).toBeLessThanOrEqual(10);
            }
    });

    it('draws a tentacle in pixels from its foot, leaning its way, its bead at the tip', () => {
        for (const angle of [-60, -20, 0, 30, 66]) {
            const rows = tentacle(angle, 3);
            const wide = rows[0]!.length;
            // Its foot the middle of its bottom row
            expect(wide % 2).toBe(1);
            expect(rows.at(-1)![(wide - 1) / 2]).toBe('o');
            // Its bead, four pixels, leaning its way from the foot
            const bead = rows.flatMap((row) => Array.from(row).flatMap((letter, x) => (letter === 't' ? [x] : [])));
            expect(bead).toHaveLength(4);
            const middle = bead.reduce((sum, x) => sum + x, 0) / bead.length - (wide - 1) / 2;
            if (angle < 0) expect(middle).toBeLessThan(0);
            if (angle > 0) expect(middle).toBeGreaterThan(0);
            expect(rows.join('')).toMatch(/^[ot.]+$/);
        }
        // Upright, as tall as its characters: its stem's rows and its bead's, 12 pixels of the page a row, 2 a pixel
        for (const length of [2, 3, 5]) expect(tentacle(0, length)).toHaveLength((length + 1) * 6);
    });

    it('draws an anemone’s core a row of characters high and wider than a bead, to stand from the sand to its tentacles’ feet', () => {
        for (const seed of SEEDS) {
            const rows = core(seeded(seed));
            // 12 pixels of the page high, as the core character's ink, 2 a pixel
            expect(rows).toHaveLength(6);
            expect(rows[0]!.length).toBeGreaterThanOrEqual(4);
            expect(rows.every((row) => row.length === rows[0]!.length)).toBe(true);
            expect(rows.join('')).toMatch(/^[old.]+$/);
            expect(rows.at(-1)).not.toContain('.');
        }
    });
});
