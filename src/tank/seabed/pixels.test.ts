import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import * as figures from './figures.ts';
import { cellsOf, colour, dress, facesLeft, pose } from './pixels.ts';
import type { Figure } from './pixels.ts';

/** A figure of each kind the floor draws, from one seed, by name. */
const FIGURES = Object.entries(figures).flatMap(([name, make]): [string, Figure][] =>
    typeof make === 'function' ? [[name, make(seeded(1))]] : []
);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

/** A colour's lightness, chroma and hue. */
const parts = (css: string) =>
    css
        .match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)!
        .slice(1)
        .map(Number);

describe('colour', () => {
    const figure: Figure = {
        poses: [['ab']],
        dyes: [{ hues: [[350, 370]], tones: { a: { l: 0.5, c: 0.1 }, b: { l: 0.8, c: 0.05, turn: 30 } } }],
        fixed: { w: '#ffffff' },
        faces: 'front'
    };
    it('draws each dye in a hue of its own ranges, wrapping past 360, its letters at their tones and turns', () => {
        for (const seed of SEEDS) {
            const palette = colour(figure, seeded(seed));
            const [l, c, hue] = parts(palette.a!);
            expect(hue! >= 350 || hue! <= 10).toBe(true);
            expect(l).toBeCloseTo(0.5, 1);
            expect(c).toBeGreaterThanOrEqual(0.075);
            expect(c).toBeLessThanOrEqual(0.12);
            expect((parts(palette.b!)[2]! - hue! + 360) % 360).toBeCloseTo(30, 0);
            expect(palette.w).toBe('#ffffff');
        }
    });

    it('never draws the same colours twice from forty seeds', () => {
        for (const [name, each] of FIGURES) {
            const palettes = SEEDS.map((seed) => JSON.stringify(colour(each, seeded(seed))));
            expect(new Set(palettes).size, name).toBe(SEEDS.length);
        }
    });

    it('draws each degree of a dye’s ranges as likely, a narrow range as seldom as it is narrow', () => {
        const narrow: Figure = {
            poses: [['a']],
            dyes: [
                {
                    hues: [
                        [0, 10],
                        [100, 190]
                    ],
                    tones: { a: { l: 0.5, c: 0.1 } }
                }
            ],
            faces: 'front'
        };
        const draws = Array.from({ length: 2000 }, (_, i) => parts(colour(narrow, seeded(i + 1)).a!)[2]!);
        const share = draws.filter((hue) => hue <= 10).length / draws.length;
        // A tenth of the degrees: a tenth of the draws, not a half
        expect(share).toBeGreaterThan(0.06);
        expect(share).toBeLessThan(0.14);
    });
});

describe('dress', () => {
    it('draws a figure either way only if it faces one', () => {
        for (const [name, figure] of FIGURES) {
            const looks = SEEDS.map((seed) => dress(figure, seeded(seed)));
            const turned = new Set(looks.map((look) => look.turned));
            expect(turned.size, name).toBe(figure.faces === 'front' ? 1 : 2);
        }
    });

    it('sinks only a thing that lies still, by up to as much as it may, its top always out', () => {
        for (const [name, figure] of FIGURES) {
            const sunk = new Set(SEEDS.map((seed) => dress(figure, seeded(seed)).sunk));
            const most = figure.sinks ?? 0;
            expect(Math.max(...sunk), name).toBe(most);
            expect(Math.min(...sunk), name).toBe(0);
            // Only a chest lies still and opens
            expect(figure.poses.length === 1 || most === 0 || name === 'chest', `${name} moves`).toBe(true);
            expect(most, name).toBeLessThan(figure.poses[0].length / 2);
        }
    });
});

describe('pose', () => {
    const figure: Figure = {
        poses: [
            ['ab.', 'cd.'],
            ['.ab', '.cd']
        ],
        dyes: [{ hues: [[0, 1]], tones: { a: { l: 0, c: 0 } } }],
        faces: 'left'
    };
    const palette = { a: '#000000' };

    it('draws a pose as drawn, or mirrored when the look is turned', () => {
        expect(pose({ figure, palette, turned: false, sunk: 0 }, 1).rows).toEqual(['.ab', '.cd']);
        expect(pose({ figure, palette, turned: true, sunk: 0 }).rows).toEqual(['.ba', '.dc']);
    });

    it('leaves out the rows under the sand', () => {
        expect(pose({ figure, palette, turned: true, sunk: 1 }).rows).toEqual(['.ba']);
    });

    it('faces the way it is drawn, the other when turned, and a front never', () => {
        const look = { figure, palette, turned: false, sunk: 0 };
        expect(facesLeft(look)).toBe(true);
        expect(facesLeft({ ...look, turned: true })).toBe(false);
        expect(facesLeft({ ...look, figure: { ...figure, faces: 'right' } })).toBe(false);
    });
});

describe('cellsOf', () => {
    it('rounds a figure up to the grid: 2 px pixels over the columns given, rows of 12 px', () => {
        const figure: Figure = {
            poses: [Array.from({ length: 13 }, () => '.'.repeat(20))],
            dyes: [{ hues: [[0, 1]], tones: {} }],
            faces: 'front'
        };
        // 40 px wide over 7 px columns, 26 px high over 12 px rows
        expect(cellsOf(figure, 7)).toEqual({ cols: 6, rows: 3 });
        // A narrower font: 40 px over 6 px columns
        expect(cellsOf(figure, 6)).toEqual({ cols: 7, rows: 3 });
    });
});
