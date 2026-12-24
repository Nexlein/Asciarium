import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { BONES, CELL, HIGH, drawSkeleton } from './skeleton.ts';

const RIBS = [0.5, 0.8, 1, 0.9];
const skeletons = Array.from({ length: 600 }, (_, seed) => drawSkeleton(RIBS, seeded(seed)));
/** The whole drawing, its characters' parts side by side. */
const whole = ({ cells }: (typeof skeletons)[number]) =>
    Array.from({ length: HIGH }, (_, y) => cells.map((rows) => rows[y]).join(''));
const parts = (rows: readonly string[]) =>
    new Set(rows.flatMap((row) => Array.from(row)).flatMap((letter) => BONES[letter]?.part ?? []));
const SPINE = (HIGH - 1) / 2;
/** How many pixels over the spine these rows start. */
const reach = (rows: readonly string[]) => SPINE - rows.findIndex((row) => row !== '.'.repeat(CELL));
/** A row without its colours. */
const shape = (row: string) => row.replaceAll(/[^.]/g, '#');

describe("the skeleton of the owner's fish in pixels", () => {
    it('is the same from the same numbers, and seldom twice the same from others', () => {
        expect(drawSkeleton(RIBS, seeded(7))).toEqual(drawSkeleton(RIBS, seeded(7)));
        expect(new Set(skeletons.map((each) => whole(each).join('/'))).size).toBeGreaterThan(590);
    });

    it('is a drawing in its letters, one part for each character of its line, as wide and as high', () => {
        for (const { cells } of skeletons) {
            expect(cells).toHaveLength(9);
            for (const rows of cells) {
                expect(isDrawing(rows, Object.keys(BONES).join(''))).toBe(true);
                expect([rows.length, rows[0]!.length]).toEqual([HIGH, CELL]);
            }
        }
    });

    it('has a spine with no gap from its tail to its skull, and stays clear of the edges, over it and under it', () => {
        for (const skeleton of skeletons) {
            const rows = whole(skeleton);
            expect(rows[SPINE]!.slice(8, 44)).not.toContain('.');
            expect([rows[0], rows.at(-1)]).toEqual(['.'.repeat(54), '.'.repeat(54)]);
        }
    });

    it("paints each part in the fish's own: its tail, its bones, and its eye, in the skull alone", () => {
        for (const { cells } of skeletons) {
            const [end, root, ...bones] = cells;
            expect(parts(end!)).toEqual(new Set(['tail']));
            expect(parts(root!)).toEqual(new Set(['tail', 'body']));
            expect(bones.slice(0, 5).every((rows) => !parts(rows).has('eye') && !parts(rows).has('tail'))).toBe(true);
            expect(parts(bones[5]!)).toEqual(new Set(['body', 'eye']));
            // The eye itself, never only the light in its socket
            expect(bones[5]!.join('')).toMatch(/[ef]/);
        }
    });

    it('grows its ribs as long as told, a pair for each character, one the mirror of the other', () => {
        for (const { cells } of skeletons) {
            expect(cells.slice(2, 6).map(reach)).toEqual([4, 6, 8, 7]);
            for (const rows of cells.slice(2, 6))
                for (let away = 1; away <= 8; away++) {
                    expect(shape(rows[SPINE - away]!)).toBe(shape(rows[SPINE + away]!));
                }
        }
    });

    it('stands its crown on the top of its skull, a pixel into the bone', () => {
        for (const { cells, foot } of skeletons) {
            const skull = Array.from({ length: HIGH }, (_, y) =>
                cells
                    .slice(6)
                    .map((rows) => rows[y])
                    .join('')
            );
            const top = skull.findIndex((row) => /[^.]/.test(row));
            // In em of the line, from its top: a pixel is a tenth of it, the drawing's middle its own
            expect(foot.down).toBeCloseTo(0.5 + (top + 1 - HIGH / 2) / 10);
            expect(skull[top]![Math.round(foot.along * 10)]).not.toBe('.');
        }
    });

    it('draws each of its features more than one way: its tail, its mouth, its eye', () => {
        const ways = (from: number, to: number) =>
            new Set(
                skeletons.map((each) =>
                    each.cells
                        .slice(from, to)
                        .map((rows) => rows.join('/'))
                        .join('|')
                )
            ).size;
        expect(ways(0, 1)).toBeGreaterThan(12);
        const eyes = skeletons.map(({ cells }) =>
            cells[7]!
                .slice(6, 11)
                .join('/')
                .replaceAll(/[^efg/]/g, '')
        );
        expect(new Set(eyes).size).toBe(4);
        const mouths = skeletons.map(({ cells }) => cells[8]!.slice(12, 14).join('/'));
        expect(new Set(mouths).size).toBeGreaterThan(8);
    });
});
