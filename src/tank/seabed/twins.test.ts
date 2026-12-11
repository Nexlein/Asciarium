import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import { art, widthOf } from './grid.ts';
import { tubeShape, tubes } from './pieces.ts';
import { cellsOf, chest } from './pixels.ts';
import { countOf, mixedWith, starFigure, tentacle, tubeFigure, withMotifs } from './twins.ts';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const DOT = ['o'];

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
            expect(figure.poses[0].join('')).toContain('l');
            const [[low, high]] = figure.dyes[0].hues;
            expect(low).toBeLessThanOrEqual(200);
            expect(high).toBeGreaterThanOrEqual(200);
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
            }
    });

    it('draws a tentacle in pixels from its foot, leaning its way, its bead at the tip', () => {
        for (const angle of [-60, -20, 0, 30, 66]) {
            const rows = tentacle(angle, 3);
            const wide = rows[0]!.length;
            // Its foot the middle of its bottom row
            expect(wide % 2).toBe(1);
            expect(rows.at(-1)![(wide - 1) / 2]).toBe('o');
            const tip = rows.findIndex((row) => row.includes('t'));
            expect(tip).toBeGreaterThanOrEqual(0);
            const x = rows[tip]!.indexOf('t');
            if (angle < 0) expect(x).toBeLessThan((wide - 1) / 2);
            if (angle > 0) expect(x).toBeGreaterThan((wide - 1) / 2 - 1);
            expect(rows.join('')).toMatch(/^[ot.]+$/);
        }
        // Longer for a longer tentacle
        expect(tentacle(0, 3).length).toBeGreaterThan(tentacle(0, 2).length);
    });

    it('draws a chest shut, then its lid lifted on its gold, of a drawn size, sunk as it may be', () => {
        const chests = SEEDS.map((seed) => chest(seeded(seed)));
        for (const figure of chests) {
            expect(figure.poses).toHaveLength(2);
            const [shut, open] = figure.poses;
            expect(shut[0]).toMatch(/^\.+$/);
            expect(open!.join('')).toContain('i');
            expect(figure.sinks).toBeGreaterThan(0);
        }
        expect(new Set(chests.map(({ poses }) => poses[0].join('/'))).size).toBeGreaterThanOrEqual(8);
    });
});
