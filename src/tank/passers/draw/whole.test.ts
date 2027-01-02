// A creature turned, faced and sized as it goes (src/tank/passers/draw/whole.ts).
import { describe, expect, it } from 'vitest';
import { MIDWAY } from '../parts.ts';
import type { Moment, Part } from '../parts.ts';
import { whole } from './whole.ts';

const PARTS: readonly Part[] = [
    {
        kind: 'hull',
        tint: 'body',
        outline: [
            [10, 0, 2],
            [0, 10, 2],
            [-10, 0, 2]
        ],
        domes: [[5, 0, 8]],
        face: '<',
        size: 6
    },
    {
        kind: 'limb',
        tint: 'body',
        line: [
            [0, 0],
            [20, 0]
        ],
        widths: [4, 2],
        text: '()',
        tip: '>'
    },
    { kind: 'eye', look: 'pale', at: [10, -4], size: 3 }
];
const at = (moment: Partial<Moment>, size?: number) => whole(() => PARTS, size)({ ...MIDWAY, ...moment });
/** Places in whole tenths, no zero below nothing. */
const tidy = (places: readonly (readonly number[])[]) =>
    places.map((place) => place.map((value) => Math.round(value * 10) / 10 + 0));
const read = (parts: readonly Part[]) => {
    const [hull, limb, eye] = parts as [
        Extract<Part, { kind: 'hull' }>,
        Extract<Part, { kind: 'limb' }>,
        Extract<Part, { at: unknown }>
    ];
    return { hull, limb, eye };
};

describe('the whole of a creature', () => {
    it('is as drawn, level and looking its own way', () => {
        expect(at({})).toMatchObject(PARTS);
    });

    it('turns about its middle, its depths kept, its character with it', () => {
        const { hull, limb, eye } = read(at({ tilt: Math.PI / 2 }));
        expect(tidy(hull.outline)).toEqual([
            [0, 10, 2],
            [-10, 0, 2],
            [0, -10, 2]
        ]);
        expect(tidy(limb.line)).toEqual([
            [0, 0],
            [0, 20]
        ]);
        expect(tidy([eye.at])).toEqual([[4, 10]]);
        expect(hull.turn).toBe(Math.PI / 2);
    });

    it('looks the other way: a character alone does too, of two each stays where its line bends its way', () => {
        const { hull, limb } = read(at({ facing: -1 }));
        expect(tidy(hull.domes)).toEqual([[-5, 0, 8]]);
        expect(hull.face).toBe('>');
        expect(limb.tip).toBe('<');
        expect(limb.text).toBe('()');
        // Halfway round it is narrower, not smaller
        expect(tidy(read(at({ facing: 0.5 })).hull.outline)[1]).toEqual([0, 10, 2]);
        expect(tidy(read(at({ facing: 0.5 })).hull.outline)[0]).toEqual([5, 0, 2]);
    });

    it('is as large as asked, its depths, its widths and its characters too', () => {
        const { hull, limb, eye } = read(at({}, 2));
        expect(tidy(hull.outline)[0]).toEqual([20, 0, 4]);
        expect(hull.size).toBe(12);
        expect(limb.widths).toEqual([8, 4]);
        expect(eye.size).toBe(6);
    });
});
