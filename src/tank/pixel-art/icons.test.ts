// The icons in pixels (src/tank/pixel-art/icons.ts): each a drawing in the colour around it, the die's faces right.
import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import {
    COPIED,
    COPY,
    DIE_FACES,
    DOWNLOAD,
    FOOD,
    LINK_OUT,
    NOT_COPIED,
    PENCIL,
    PICTURE,
    SHARE,
    STICKER,
    TEXT,
    WHOLE_FISH,
    die
} from './icons.ts';

/** How many pixels are lit inside a die's edge. */
const pips = (rows: readonly string[]) =>
    rows
        .slice(1, -1)
        .reduce((count, row) => count + Array.from(row.slice(1, -1)).filter((pixel) => pixel === 'o').length, 0);

describe('the icons', () => {
    it('are drawings in the colour around them', () => {
        for (const rows of [
            ...DIE_FACES.map(die),
            LINK_OUT,
            PENCIL,
            WHOLE_FISH,
            DOWNLOAD,
            FOOD,
            SHARE,
            COPY,
            COPIED,
            NOT_COPIED,
            PICTURE,
            STICKER,
            TEXT
        ]) {
            expect(isDrawing(rows, 'o')).toBe(true);
        }
    });

    it('show each face of the die with as many pips, inside an edge with its corners cut', () => {
        expect(DIE_FACES.map((face) => pips(die(face)))).toEqual([1, 2, 3, 4, 5, 6]);
        expect(die(1)).toEqual([
            '.ooooooo.',
            'o.......o',
            'o.......o',
            'o.......o',
            'o...o...o',
            'o.......o',
            'o.......o',
            'o.......o',
            '.ooooooo.'
        ]);
    });
});
