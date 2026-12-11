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
    it('is there: the nine small creatures and things', () => {
        expect(FIGURES.map(([name]) => name).toSorted()).toEqual([
            'ANCHOR',
            'CLAM',
            'CRAB',
            'HERMIT',
            'SCALLOP',
            'SEAHORSE',
            'SHRIMP',
            'SNAIL',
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

    it('draws a pose as drawn, or mirrored when the look is turned', () => {
        const palette = figure.palettes[0];
        expect(pose({ figure, palette, turned: false }, 1).rows).toEqual(['.ab', '.cd']);
        expect(pose({ figure, palette, turned: true }).rows).toEqual(['.ba', '.dc']);
    });

    it('faces the way it is drawn, the other when turned, and a front never', () => {
        const palette = figure.palettes[0];
        expect(facesLeft({ figure, palette, turned: false })).toBe(true);
        expect(facesLeft({ figure, palette, turned: true })).toBe(false);
        expect(facesLeft({ figure: { ...figure, faces: 'right' }, palette, turned: false })).toBe(false);
    });
});

describe('cellsOf', () => {
    it('rounds a figure up to the grid: 2 px pixels, columns of 7 px at the narrowest, rows of 12 px', () => {
        const figure: Figure = {
            poses: [Array.from({ length: 13 }, () => '.'.repeat(20))],
            palettes: [{}],
            faces: 'front'
        };
        // 40 px wide over 7 px columns, 26 px high over 12 px rows
        expect(cellsOf(figure)).toEqual({ cols: 6, rows: 3 });
    });
});
