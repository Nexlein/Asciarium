import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import * as figures from './figures.ts';
import { cellsOf, dress, facesLeft, pose } from './pixels.ts';
import type { Figure } from './pixels.ts';

/** A figure of each kind the floor draws, from one seed, by name. */
const FIGURES = Object.entries(figures).flatMap(([name, make]): [string, Figure][] =>
    typeof make === 'function' ? [[name, make(seeded(1))]] : []
);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('dress', () => {
    it('never draws the same colours twice from forty seeds', () => {
        for (const [name, each] of FIGURES) {
            const palettes = SEEDS.map((seed) => JSON.stringify(dress(each, seeded(seed)).palette));
            expect(new Set(palettes).size, name).toBe(SEEDS.length);
        }
    });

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
