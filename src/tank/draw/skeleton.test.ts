import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { CELL, HIGH, LETTERS, drawSkeleton } from './skeleton.ts';

const RIBS = [0.5, 0.8, 1, 0.9];
const skeletons = Array.from({ length: 600 }, (_, seed) => drawSkeleton(RIBS, seeded(seed)));
/** The whole drawing, its characters' parts side by side. */
const whole = ({ cells }: (typeof skeletons)[number]) =>
    Array.from({ length: HIGH }, (_, y) => cells.map((rows) => rows[y]).join(''));
const parts = (rows: readonly string[]) =>
    new Set(rows.flatMap((row) => Array.from(row)).flatMap((letter) => LETTERS[letter]?.part ?? []));
const SPINE = (HIGH - 1) / 2;
/** How many pixels over the spine these rows start. */
const reach = (rows: readonly string[]) => SPINE - rows.findIndex((row) => row !== '.'.repeat(CELL));
/** A row without its colours. */
const shape = (row: string) => row.replaceAll(/[^.]/g, '#');
/** How many ways these columns and rows are drawn, as `seen` reads them. */
const ways = ([from, to]: [number, number], [top, end]: [number, number], seen: (row: string) => string) =>
    new Set(
        skeletons.map((each) =>
            whole(each)
                .slice(top, end)
                .map((row) => seen(row.slice(from, to)))
                .join('/')
        )
    ).size;
/** A row's eye alone, its colours. */
const ember = (row: string) => row.replaceAll(/[^efg]/g, '');

describe("the skeleton of the owner's fish in pixels", () => {
    it('is the same from the same numbers, and seldom twice the same from others', () => {
        expect(drawSkeleton(RIBS, seeded(7))).toEqual(drawSkeleton(RIBS, seeded(7)));
        expect(new Set(skeletons.map((each) => whole(each).join('/'))).size).toBeGreaterThan(590);
    });

    it('is a drawing in its letters, one part for each character of its line, as wide and as high', () => {
        for (const { cells } of skeletons) {
            expect(cells).toHaveLength(9);
            for (const rows of cells) {
                expect(isDrawing(rows, Object.keys(LETTERS).join(''))).toBe(true);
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
        for (const skeleton of skeletons) {
            const { foot } = skeleton;
            const skull = whole(skeleton).map((row) => row.slice(36));
            const top = skull.findIndex((row) => /[^.]/.test(row));
            // In em of the line, from its top: a pixel is a tenth of it, the drawing's middle its own
            expect(foot.down).toBeCloseTo(0.5 + (top + 1 - HIGH / 2) / 10);
            expect(skull[top]![Math.floor(foot.along * 10)]).not.toBe('.');
        }
    });

    it('drops its jaw as it eats: the bone under its mouth, whole, and no other', () => {
        for (const skeleton of skeletons) {
            const skull = whole(skeleton).map((row) => row.slice(36));
            for (let x = 0; x < 18; x++) {
                const column = skull.map((row) => row[x]!);
                const jaw = column.findIndex((letter) => LETTERS[letter]?.jaw);
                // Under the mouth, down to the bottom of the skull
                if (jaw === -1) continue;
                expect(jaw).toBeGreaterThan(SPINE + 1);
                expect(column.slice(jaw).every((letter) => letter === '.' || LETTERS[letter]!.jaw)).toBe(true);
            }
            // Some of it always there to drop, joined to the skull behind it
            expect(skull.some((row) => /[jk]{2}/.test(row))).toBe(true);
            expect(skull.some((row) => /[^.jk][jk]/.test(row))).toBe(true);
        }
    });

    it('hangs each of its teeth from the bone, and sets its eye in it, no water by its socket', () => {
        for (const skeleton of skeletons) {
            const skull = whole(skeleton).map((row) => row.slice(36));
            skull.forEach((row, y) => {
                for (const [x, letter] of Array.from(row).entries()) {
                    if (letter === 'l' && y > SPINE) expect(skull[y - 1]![x]).not.toBe('.');
                    if (LETTERS[letter]?.part !== 'eye') continue;
                    const around = [row[x - 1], row[x + 1], skull[y - 1]![x], skull[y + 1]![x]];
                    expect(around).not.toContain('.');
                }
            });
        }
    });

    it('draws each of its features many ways, none from a list: its tail, its gill, its eye, its mouth', () => {
        expect(ways([0, 12], [0, HIGH], shape)).toBeGreaterThan(40);
        expect(ways([37, 42], [SPINE - 3, SPINE + 4], shape)).toBeGreaterThan(12);
        expect(ways([36, 54], [0, SPINE + 1], ember)).toBeGreaterThan(20);
        expect(ways([44, 54], [SPINE + 1, HIGH], shape)).toBeGreaterThan(60);
    });
});
