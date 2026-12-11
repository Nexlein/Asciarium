import { describe, expect, it } from 'vitest';
import { seeded } from '../sim.ts';
import * as pixels from './pixels.ts';
import type { Figure } from './pixels.ts';

const { cellsOf, dress, facesLeft, pose } = pixels;

/** Every figure the module draws, by name. */
const FIGURES = Object.entries(pixels).filter(
    (entry): entry is [string, Figure] => typeof entry[1] === 'object' && 'poses' in entry[1]
);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('every figure', () => {
    it('is there: the small creatures and things', () => {
        expect(FIGURES.map(([name]) => name).toSorted()).toEqual([
            'ANCHOR',
            'BOTTLE',
            'CLAM',
            'COCKLE',
            'CRAB',
            'HERMIT',
            'PEBBLES',
            'SCALLOP',
            'SEAHORSE',
            'SHRIMP',
            'SNAIL',
            'SPIRAL',
            'URCHIN'
        ]);
    });

    it('has poses of one size, each standing on its foot row, no clear column at its sides', () => {
        for (const [name, { poses }] of FIGURES) {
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

    it('has more than one palette, each colouring every letter it draws and no other', () => {
        for (const [name, { poses, palettes }] of FIGURES) {
            expect(palettes.length, name).toBeGreaterThan(1);
            const letters = new Set(poses.flatMap((rows) => rows.flatMap((row) => Array.from(row))));
            letters.delete('.');
            for (const palette of palettes) {
                expect(Object.keys(palette).toSorted(), name).toEqual([...letters].toSorted());
                for (const letter of letters) expect(palette[letter], `${name} ${letter}`).toMatch(/^#[0-9a-f]{6}$/);
            }
        }
    });
});

describe('dress', () => {
    it('draws a figure in each of its palettes, and either way only if it faces one', () => {
        for (const [name, figure] of FIGURES) {
            const looks = SEEDS.map((seed) => dress(figure, seeded(seed)));
            expect(new Set(looks.map(({ palette }) => palette)).size, name).toBe(figure.palettes.length);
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
    });
});

describe('pose', () => {
    const figure: Figure = {
        poses: [
            ['ab.', 'cd.'],
            ['.ab', '.cd']
        ],
        palettes: [{ a: '#000000' }],
        faces: 'left'
    };
    const palette = figure.palettes[0];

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
            palettes: [{}],
            faces: 'front'
        };
        // 40 px wide over 7 px columns, 26 px high over 12 px rows
        expect(cellsOf(figure, 7)).toEqual({ cols: 6, rows: 3 });
        // A narrower font: 40 px over 6 px columns
        expect(cellsOf(figure, 6)).toEqual({ cols: 7, rows: 3 });
    });
});
