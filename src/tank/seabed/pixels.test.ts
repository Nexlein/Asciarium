import { describe, expect, it } from 'vitest';
import { seeded } from '../chance.ts';
import * as pixels from './pixels.ts';
import type { Figure } from './pixels.ts';
import { tubeShape } from './pieces.ts';
import { starFigure, starShape, tubeFigure } from './twins.ts';

const { bottle, cellsOf, chest, colour, dress, facesLeft, pebbles, pose } = pixels;

/** Every figure the module draws, by name. */
const FIGURES = Object.entries(pixels).filter(
    (entry): entry is [string, Figure] => typeof entry[1] === 'object' && 'poses' in entry[1]
);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
/** Figures drawn for a floor, from a few seeds: the bottle, pebbles, a chest, and the twins in pixels. */
const DRAWN: [string, Figure][] = SEEDS.flatMap((seed) => [
    [`bottle ${seed}`, bottle(seeded(seed))],
    [`pebbles ${seed}`, pebbles(seeded(seed))],
    [`chest ${seed}`, chest(seeded(seed))],
    [`starfish ${seed}`, starFigure(starShape(seeded(seed)), (seed * 37) % 360)],
    [`tubes ${seed}`, tubeFigure(tubeShape(seeded(seed), (seed % 5) / 4), (seed * 53) % 360)]
]);

describe('every figure', () => {
    it('is there: the small creatures and things', () => {
        expect(FIGURES.map(([name]) => name).toSorted()).toEqual([
            'ANCHOR',
            'CLAM',
            'COCKLE',
            'CRAB',
            'HERMIT',
            'SCALLOP',
            'SEAHORSE',
            'SHRIMP',
            'SNAIL',
            'SPIRAL',
            'URCHIN'
        ]);
    });

    it('has poses of one size, each standing on its foot row, no clear column at its sides', () => {
        for (const [name, { poses }] of [...FIGURES, ...DRAWN]) {
            const [first] = poses;
            for (const rows of poses) {
                expect(rows, name).toHaveLength(first.length);
                for (const row of rows) expect(row, name).toHaveLength(first[0]!.length);
                // None hangs over the sand
                expect(rows.at(-1), name).toMatch(/[^.]/);
            }
            // Its width is what it shows
            const all = poses.flat();
            expect(
                all.some((row) => row[0] !== '.'),
                name
            ).toBe(true);
            expect(
                all.some((row) => row.at(-1) !== '.'),
                name
            ).toBe(true);
        }
    });

    it('colours every letter it draws, each once, in a dye or fixed', () => {
        for (const [name, { poses, dyes, fixed = {} }] of [...FIGURES, ...DRAWN]) {
            const letters = new Set(poses.flatMap((rows) => rows.flatMap((row) => Array.from(row))));
            letters.delete('.');
            const coloured = [...dyes.flatMap(({ tones }) => Object.keys(tones)), ...Object.keys(fixed)];
            expect(new Set(coloured).size, name).toBe(coloured.length);
            for (const letter of letters) expect(coloured, `${name} ${letter}`).toContain(letter);
            for (const [letter, value] of Object.entries(fixed))
                expect(value, `${name} ${letter}`).toMatch(/^#[0-9a-f]{6}$/);
            for (const { hues } of dyes) for (const [from, to] of hues) expect(from, name).toBeLessThan(to);
        }
    });
});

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
        const drawn: [string, Figure][] = [
            ['a bottle', bottle(seeded(1))],
            ['pebbles', pebbles(seeded(1))]
        ];
        for (const [name, each] of [...FIGURES, ...drawn]) {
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
            expect(figure.poses.length === 1 || most === 0, `${name} moves`).toBe(true);
            expect(most, name).toBeLessThan(figure.poses[0].length / 2);
        }
        for (const [name, figure] of DRAWN) expect(figure.sinks ?? 0, name).toBeLessThan(figure.poses[0].length / 2);
    });
});

describe('bottle', () => {
    it('is drawn long or short, corked or open, empty, part full or with a message', () => {
        const bottles = SEEDS.map((seed) => bottle(seeded(seed)).poses[0]);
        expect(new Set(bottles.map((rows) => rows.length)).size).toBeGreaterThan(5);
        for (const [letter, what] of [
            ['c', 'a cork'],
            ['r', 'a message'],
            ['f', 'something in it']
        ]) {
            const holding = bottles.filter((rows) => rows.some((row) => row.includes(letter!)));
            expect(holding.length, what).toBeGreaterThan(0);
            expect(holding.length, what).toBeLessThan(bottles.length);
        }
        // A message only behind a cork
        for (const rows of bottles) if (rows.some((row) => row.includes('r'))) expect(rows.join('')).toContain('c');
    });
});

describe('pebbles', () => {
    it('lays one to three, each of its own size', () => {
        const drawn = SEEDS.map((seed) => pebbles(seeded(seed)).poses[0]);
        // Pebbles a clear column apart: as many as the foot row has runs
        const counts = drawn.map((rows) => rows.at(-1)!.split('.').filter(Boolean).length);
        expect(new Set(counts)).toEqual(new Set([1, 2, 3]));
        expect(new Set(drawn.map((rows) => rows.join('\n'))).size).toBeGreaterThan(30);
    });
});

describe('chest', () => {
    it('is drawn shut, then its lid lifted on its gold, of a drawn size, sunk as it may be', () => {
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
