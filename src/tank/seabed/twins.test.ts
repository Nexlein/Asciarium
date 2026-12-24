import { describe, expect, it } from 'vitest';
import { colour } from '../pixel-art/dyes.ts';
import { seeded } from '../world/chance.ts';
import { FITS, GRID, art, widthOf } from './grid.ts';
import { anemoneShape, anglesOf, tubeShape, tubes } from './pieces.ts';
import { cellsOf } from './looks.ts';
import type { Figure } from './pixels.ts';
import { core, countOf, mixedWith, starFigure, starShape, tentacle, tubeFigure, withMotifs } from './twins.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const DOT = ['o'];

/** The hues a figure is drawn in, coloured `times` over: the last number of each of its palette's oklch colours. */
function huesOf(figure: Figure, times: number): number[] {
    return Array.from({ length: times }, (_, i) =>
        Object.values(colour(figure, seeded(i + 1))).map((each) => Number(/([\d.]+)\)$/.exec(each)![1]))
    ).flat();
}

/** How far a point lies from the segment from the heart to an arm's end. */
function offSegment(x: number, y: number, end: { x: number; y: number }): number {
    const along = Math.max(0, Math.min(1, (x * end.x + y * end.y) / (end.x * end.x + end.y * end.y)));
    return Math.hypot(x - along * end.x, y - along * end.y);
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

    it('draws a starfish in pixels: five arms of its length round its lit heart, its body on them, in its hue', () => {
        const ARMS = 5;
        for (const arm of [3, 4, 5])
            for (let t = 0; t < 12; t++) {
                const turn = (t / 12) * ((2 * Math.PI) / ARMS);
                const rows = starFigure({ arm, turn }, 200).poses[0];
                const heart = rows.findIndex((row) => row.includes('l'));
                const at = { x: rows[heart]!.indexOf('l'), y: heart };
                const ends = Array.from({ length: ARMS }, (_, k) => turn + (k * 2 * Math.PI) / ARMS).map((angle) => ({
                    x: Math.cos(angle) * arm,
                    y: Math.sin(angle) * arm
                }));
                // Thick at the heart: the pixels round it nearly all its body
                const round = rows
                    .slice(at.y - 1, at.y + 2)
                    .flatMap((row) => Array.from(row.slice(at.x - 1, at.x + 2)))
                    .filter((letter) => letter === 's');
                expect(round.length, `${arm} ${t}`).toBeGreaterThanOrEqual(7);
                // Each arm reaches its tip, the pixel its end rounds to either way
                const body = rows.flatMap((row, y) =>
                    Array.from(row).flatMap((letter, x) => (letter === 's' ? [{ x: x - at.x, y: y - at.y }] : []))
                );
                for (const end of ends)
                    expect(
                        body.some(({ x, y }) => Math.abs(x - end.x) <= 0.5 + 1e-9 && Math.abs(y - end.y) <= 0.5 + 1e-9),
                        `${arm} ${t}`
                    ).toBe(true);
                // And nothing else is drawn: its body lies on the arms, thick by a pixel at the heart
                for (const { x, y } of body)
                    expect(Math.min(...ends.map((end) => offSegment(x, y, end))), `${arm} ${t}`).toBeLessThanOrEqual(
                        1.75
                    );
            }
        const stars = SEEDS.map((seed) => starShape(seeded(seed)));
        expect(new Set(stars.map(({ arm }) => arm))).toEqual(new Set([3, 4, 5]));
        for (const shape of stars)
            for (const hue of huesOf(starFigure(shape, 200), 10)) expect(Math.abs(hue - 200)).toBeLessThanOrEqual(10);
    });

    it('draws sponge tubes in pixels from their shape, in no more columns than their characters take', () => {
        for (const seed of SEEDS)
            for (const size of [0, 0.5, 1]) {
                const shape = tubeShape(seeded(seed), size);
                const figure = tubeFigure(shape, 120);
                const chars = tubes(seeded(seed), size);
                expect(cellsOf(figure, GRID.narrowest).cols).toBeLessThanOrEqual(widthOf(chars));
                expect(cellsOf(figure, GRID.narrowest).cols).toBeGreaterThanOrEqual(widthOf(chars) - 1);
                expect(cellsOf(figure, GRID.narrowest).rows).toBeLessThanOrEqual(chars.length + 1);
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
        // Upright, as tall as its characters: its stem's rows and its bead's
        for (const length of [2, 3, 5]) expect(tentacle(0, length)).toHaveLength((length + 1) * FITS.up);
    });

    it('draws a tentacle and its twin across the anemone as each other’s mirror', () => {
        // The angles real anemones fan their tentacles to, each paired with its twin across
        for (const seed of SEEDS) {
            const shape = anemoneShape(seeded(seed));
            const angles = anglesOf(shape);
            angles.forEach((angle, i) => {
                // Upright, a bead two pixels wide has no middle to stand on
                if (angle === 0) return;
                const mirrored = tentacle(angle, shape.length).map((row) => Array.from(row).toReversed().join(''));
                expect(tentacle(angles.at(-1 - i)!, shape.length), `${seed} ${i}`).toEqual(mirrored);
            });
        }
    });

    it('draws an anemone’s core a row of characters high and wider than a bead, to stand from the sand to its tentacles’ feet', () => {
        for (const seed of SEEDS) {
            const rows = core(seeded(seed));
            // A row of characters high, as the core character's ink
            expect(rows).toHaveLength(FITS.up);
            expect(rows[0]!.length).toBeGreaterThanOrEqual(4);
            expect(rows.every((row) => row.length === rows[0]!.length)).toBe(true);
            expect(rows.join('')).toMatch(/^[old.]+$/);
            expect(rows.at(-1)).not.toContain('.');
            // Its top rounded: its corners clear, the rest of its top drawn
            expect(rows[0]).toMatch(/^\.[old]+\.$/);
        }
    });
});
