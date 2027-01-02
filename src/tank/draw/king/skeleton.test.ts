import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../../tests/fixtures.ts';
import { seeded } from '../../world/chance.ts';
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
/** The column of a row's gill, the first gap past the back of its skull. */
const gillOf = (row: string) => /^\.*[^.]+/.exec(row)![0].length;
/** Whether its gill leans toward the tail away from the spine (-1), toward the snout (1), or neither, in these rows. */
const leaning = (rows: readonly string[]) => Math.sign(gillOf(rows[SPINE - 3]!) - gillOf(rows[SPINE - 1]!));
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

    it('stands its crown on the top of its skull, a little back, a pixel and a half into the bone', () => {
        for (const skeleton of skeletons) {
            const { foot } = skeleton;
            const skull = whole(skeleton).map((row) => row.slice(36));
            const top = skull.findIndex((row) => /[^.]/.test(row));
            // In em of the line, from its top: a pixel is a tenth of it, the drawing's middle its own
            expect(foot.down).toBeCloseTo(0.5 + (top + 1.5 - HIGH / 2) / 10);
            const column = Math.floor(foot.along * 10);
            expect(skull[top + 1]![column]).not.toBe('.');
            // Behind its eye, and its middle in the back half of the skull
            expect(column).toBeGreaterThan(2);
            expect(column).toBeLessThan(7);
        }
    });

    it('has a pointed skull, in one piece: it only narrows to its snout, two pixels high there at most', () => {
        for (const skeleton of skeletons) {
            const skull = whole(skeleton).map((row) => row.slice(36));
            const column = (x: number) => skull.map((row) => row[x]!);
            const high = (x: number) =>
                column(x).findLastIndex((at) => at !== '.') - column(x).findIndex((at) => at !== '.');
            for (let x = 7; x < 16; x++) expect(high(x + 1)).toBeLessThanOrEqual(high(x));
            expect(high(7)).toBeGreaterThan(8);
            expect(high(17)).toBeLessThan(2);
            // A wedge, not a ball: half way to its snout, it has lost a quarter of its height or more
            expect(high(12) / high(7)).toBeLessThan(0.75);
            // From the spine, side by side, every pixel of it is reached
            const bone = new Set(
                skull.flatMap((row, y) => Array.from(row, (at, x) => (at === '.' ? [] : [`${x} ${y}`])).flat())
            );
            const next = [[0, SPINE]];
            for (const [x, y] of next)
                if (bone.delete(`${x} ${y}`)) next.push([x! - 1, y!], [x! + 1, y!], [x!, y! - 1], [x!, y! + 1]);
            expect([...bone]).toEqual([]);
        }
    });

    it('bows its back out or in, as often, its gill as its back', () => {
        const backs = skeletons.map((each) => whole(each).map((row) => row.slice(36, 44)));
        // In, its corners reach back past the middle of its back
        const inward = backs.filter((rows) => rows[SPINE - 7]![0] !== '.' && rows[SPINE - 1]![0] === '.');
        expect(inward.length / backs.length).toBeGreaterThan(0.4);
        expect(inward.length / backs.length).toBeLessThan(0.6);
        // Its gill as its back
        expect(inward.map(leaning)).not.toContain(1);
        expect(new Set(backs.filter((rows) => !inward.includes(rows)).map(leaning))).toEqual(new Set([1]));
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

    it('has teeth in most of its mouths, none in the others', () => {
        const toothed = skeletons.filter((each) => whole(each)[SPINE + 1]!.slice(44).includes('l'));
        expect(toothed.length / skeletons.length).toBeGreaterThan(0.5);
        expect(toothed.length / skeletons.length).toBeLessThan(0.9);
    });

    it('draws each of its features many ways, none from a list: its tail, its gill, its eye, its mouth', () => {
        expect(ways([0, 12], [0, HIGH], shape)).toBeGreaterThan(40);
        expect(ways([37, 42], [SPINE - 3, SPINE + 4], shape)).toBeGreaterThan(12);
        expect(ways([36, 54], [0, SPINE + 1], ember)).toBeGreaterThan(20);
        expect(ways([44, 54], [SPINE + 1, HIGH], shape)).toBeGreaterThan(60);
    });
});
