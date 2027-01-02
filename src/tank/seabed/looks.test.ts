import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { cellsOf, dress, facesLeft, pose } from './looks.ts';
import type { Thing } from './looks.ts';
import type { Model } from './low-poly/model.ts';
import { tintsOf } from '../low-poly/tints.ts';
import type { Figure } from './figures/figure.ts';
import { seaFlowers } from './relief/garden.ts';
import { THINGS, drawThing } from './things.ts';
import type { Kind } from './things.ts';

/** A thing of each kind the floor draws, in each style, from one seed, by name. */
const DRAWN = Object.keys(THINGS).flatMap((kind) =>
    (['pixel', 'facets'] as const).map((style): [string, Figure | Model] => [
        `${kind}, ${style}`,
        drawThing(kind as Kind, style, seeded(1))
    ])
);
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('dress', () => {
    it('never draws the same colours twice from forty seeds', () => {
        for (const [name, thing] of DRAWN) {
            const colours = SEEDS.map((seed) => {
                const look = dress(thing, seeded(seed));
                return JSON.stringify('palette' in look ? look.palette : look.paints);
            });
            expect(new Set(colours).size, name).toBe(SEEDS.length);
        }
    });

    it('colours a model that has a hue of its own in it', () => {
        const [, model] = DRAWN.find(([name]) => name === 'crab, facets')!;
        for (const seed of SEEDS) {
            const look = dress({ ...(model as Model), hue: 200 }, seeded(seed));
            expect('paints' in look && look.paints.body.night.h).toBe(200);
        }
    });

    it('draws a thing either way only if it faces one', () => {
        for (const [name, thing] of DRAWN) {
            const looks = SEEDS.map((seed) => dress(thing, seeded(seed)));
            const turned = new Set(looks.map((look) => look.turned));
            expect(turned.size, name).toBe(thing.facing === 'front' ? 1 : 2);
        }
    });

    it('sinks only a thing that lies still, by up to as much as it may, its top always out', () => {
        for (const [name, thing] of DRAWN) {
            const sunk = SEEDS.map((seed) => dress(thing, seeded(seed)).sunk);
            const most = ('sinks' in thing && thing.sinks) || 0;
            // To the row for a figure; anywhere up to it for a model
            expect(Math.max(...sunk), name).toBeLessThanOrEqual(most);
            expect(Math.max(...sunk), name).toBeGreaterThanOrEqual(0.9 * most);
            expect(Math.min(...sunk), name).toBeGreaterThanOrEqual(0);
            expect(Math.min(...sunk), name).toBeLessThanOrEqual(0.1 * most);
            // Only a chest lies still and opens
            expect(thing.poses.length === 1 || most === 0 || name.startsWith('chest'), `${name} moves`).toBe(true);
            expect(most, name).toBeLessThan(('dyes' in thing ? thing.poses[0].length : thing.poses[0].high) / 2);
        }
    });
});

/** A triangle that points right, from `left` on. */
const arrow = (left: number) =>
    [
        [left, 0, 0],
        [left + 1, 2, 3],
        [left, 4, 0]
    ] as const;

/** It alone, in a box of its own. */
const arrowed = (left: number) => ({ wide: 5, high: 4, faces: [{ colour: 'body' as const, points: arrow(left) }] });

describe('pose', () => {
    const figure: Figure = {
        poses: [
            ['ab.', 'cd.'],
            ['.ab', '.cd']
        ],
        dyes: [{ hues: [[0, 1]], tones: { a: { l: 0, c: 0 } } }],
        facing: 'left'
    };
    const palette = { a: '#000000' };

    it('draws a pose as drawn, or mirrored when the look is turned', () => {
        expect(pose({ thing: figure, palette, turned: false, sunk: 0 }, 1)).toEqual({ rows: ['.ab', '.cd'], palette });
        expect(pose({ thing: figure, palette, turned: true, sunk: 0 })).toEqual({ rows: ['.ba', '.dc'], palette });
    });

    it('leaves out the rows under the sand', () => {
        expect(pose({ thing: figure, palette, turned: true, sunk: 1 })).toEqual({ rows: ['.ba'], palette });
    });

    it('turns and sinks a model as it does a figure: its points mirrored, its box cut at the sand', () => {
        const model: Model = { poses: [arrowed(0), arrowed(2)], facing: 'right' };
        const paints = tintsOf(seeded(1));
        expect(pose({ thing: model, paints, turned: false, sunk: 0 }, 1)).toEqual({ solid: arrowed(2), paints });
        const mirrored = [
            [5, 0, 0],
            [4, 2, 3],
            [5, 4, 0]
        ];
        expect(pose({ thing: model, paints, turned: true, sunk: 1.5 })).toEqual({
            solid: { wide: 5, high: 2.5, faces: [{ colour: 'body', points: mirrored }] },
            paints
        });
    });

    it('stands what grows as it is, whole, in the pose asked for or its first', () => {
        const thing = seaFlowers(seeded(1), 0.5);
        const look = dress(thing, seeded(2));
        expect(look).toMatchObject({ turned: false, sunk: 0 });
        for (const [index, relief] of [
            [0, thing.reliefs[0]],
            [1, thing.reliefs[1]],
            [2, thing.reliefs[0]]
        ] as const)
            expect(pose(look, index)).toEqual({ relief, paints: 'paints' in look && look.paints });
    });

    it('faces the way it is drawn, the other when turned, and a front never', () => {
        const look = { thing: figure, palette, turned: false, sunk: 0 };
        expect(facesLeft(look)).toBe(true);
        expect(facesLeft({ ...look, turned: true })).toBe(false);
        expect(facesLeft({ ...look, thing: { ...figure, facing: 'right' } })).toBe(false);
    });
});

describe('cellsOf', () => {
    it('rounds a thing up to the grid: 2 px pixels over the columns given, rows of 12 px', () => {
        const figure: Figure = {
            poses: [Array.from({ length: 13 }, () => '.'.repeat(20))],
            dyes: [{ hues: [[0, 1]], tones: {} }],
            facing: 'front'
        };
        // 40 px wide over 7 px columns, 26 px high over 12 px rows
        expect(cellsOf(figure, 7)).toEqual({ cols: 6, rows: 3 });
        // A narrower font: 40 px over 6 px columns
        expect(cellsOf(figure, 6)).toEqual({ cols: 7, rows: 3 });
        // As one whose pixels take the light
        const grown: Thing = { reliefs: [{ wide: 20, high: 13, grains: [] }], facing: 'front' };
        expect(cellsOf(grown, 7)).toEqual({ cols: 6, rows: 3 });
        // A model's units are pixels
        expect(cellsOf({ poses: [{ wide: 40, high: 26, faces: [] }], facing: 'front' }, 7)).toEqual({
            cols: 6,
            rows: 3
        });
    });
});
