import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../../tests/fixtures.ts';
import { seeded } from '../../world/chance.ts';
import { GLYPHS } from '../../world/glyphs.ts';
import { CROWN, drawCrown, elapsed, riseOf } from './crown.ts';
import type { Crown } from './crown.ts';

const FOOT = { along: 0.7, down: 0.1 };
const crowns = Array.from({ length: 1200 }, (_, seed) => drawCrown(seeded(seed), FOOT));
/** What a crown is drawn in: low poly, pixels alone, characters alone, or pixels and characters. */
const styleOf = ({ pixels, solid, marks }: Crown) =>
    solid ? 'low poly' : !pixels ? 'ascii' : marks.length > 0 ? 'mixed' : 'pixel';
const inStyle = (style: ReturnType<typeof styleOf>) => crowns.filter((crown) => styleOf(crown) === style);
const mirrored = (text: string) => Array.from(text).toReversed().join('');
/** A crown's characters, its band's first if it has one in characters. */
const written = ({ marks }: Crown) => marks.map(({ character }) => character).join('');
/** How high its pixels stand in each column, from its foot. */
const heights = (rows: readonly string[]) =>
    Array.from(rows[0]!, (_letter, x) => rows.length - rows.findIndex((row) => row[x] !== '.'));
/** What its middle point ends in: a light, a jewel, or its gold. */
const tip = (rows: readonly string[]) => rows.map((row) => row[(row.length - 1) / 2]!).find((at) => at !== '.');
/** Whether a light lies on its shoulders, inside its side points, as high as its body. */
const shoulder = (rows: readonly string[]) => rows.at(-2)![1] === 'l' || rows.at(-3)![1] === 'l';

describe("the crown of the owner's fish", () => {
    it('is the same from the same numbers, and seldom twice the same from others', () => {
        expect(drawCrown(seeded(7), FOOT)).toEqual(drawCrown(seeded(7), FOOT));
        for (const [style, least] of [
            ['pixel', 120],
            ['mixed', 90],
            ['ascii', 50],
            ['low poly', 250]
        ] as const) {
            const looks = new Set(
                inStyle(style).map(
                    (crown) => written(crown) + (crown.pixels?.rows.join('/') ?? '') + JSON.stringify(crown.solid)
                )
            );
            expect(looks.size, style).toBeGreaterThan(least);
        }
        expect(new Set(crowns.map(({ jewel }) => jewel)).size).toBeGreaterThan(200);
        expect(new Set(crowns.map(({ gold }) => gold.toFixed(1))).size).toBeGreaterThan(150);
        expect(new Set(crowns.map(({ lean }) => lean)).size).toBe(10);
    });

    it('comes in pixels, in characters, in both or in low poly, about as often', () => {
        for (const style of ['pixel', 'ascii', 'mixed', 'low poly'] as const)
            expect(inStyle(style).length / crowns.length, style).toBeCloseTo(1 / 4, 0.9);
        for (const { pixels, marks } of inStyle('low poly')) expect([pixels, marks]).toEqual([undefined, []]);
        for (const { marks } of inStyle('ascii')) expect(marks).toHaveLength(6);
        for (const { pixels, marks } of inStyle('mixed')) expect([pixels?.rows.length, marks.length]).toEqual([2, 3]);
    });

    it('is a drawing in its palette, each side the mirror of the other: one crown serves both ways', () => {
        for (const { pixels } of crowns) {
            if (!pixels) continue;
            expect(isDrawing(pixels.rows, Object.keys(pixels.palette).join(''))).toBe(true);
            for (const row of pixels.rows) expect(mirrored(row)).toBe(row);
        }
        for (const { marks } of crowns) {
            const across = marks.map(({ x }) => x);
            expect(across.reduce((sum, x) => sum + x, 0)).toBeCloseTo(0);
        }
    });

    it('stands in three points at least, each valley two pixels deep, never as tall as wide', () => {
        for (const { pixels } of inStyle('pixel')) {
            const rows = pixels!.rows;
            const outline = heights(rows);
            const peaks = [...outline.keys()].filter(
                (x) => outline[x]! > (outline[x - 1] ?? 0) && outline[x]! >= (outline[x + 1] ?? 0)
            );
            expect(peaks.length, rows.join('\n')).toBeGreaterThanOrEqual(3);
            for (const [before, peak] of peaks.slice(1).entries()) {
                const between = outline.slice(peaks[before], peak + 1);
                const lower = Math.min(between[0]!, between.at(-1)!);
                expect(lower - Math.min(...between), rows.join('\n')).toBeGreaterThanOrEqual(2);
            }
            expect(rows.length).toBeLessThan(rows[0]!.length);
            // About as wide as a character and a half, so it stays off the next fish's line
            expect(rows[0]!.length * CROWN.pixel).toBeLessThan(1.1);
        }
    });

    it('rises as often low as high, a narrow one too, and carries jewels, light on its tips and its shoulders', () => {
        const all = inStyle('pixel').map(({ pixels }) => pixels!.rows);
        const narrow = all.filter((rows) => rows[0]!.length === 7).map((rows) => heights(rows)[3]!);
        expect(new Set(narrow)).toEqual(new Set([4, 5]));
        expect(narrow.filter((high) => high === 4).length / narrow.length).toBeCloseTo(0.5, 0.7);
        const share = (has: (rows: readonly string[]) => boolean) => all.filter(has).length / all.length;
        // Its band's jewels, on the row over its foot; then its caps
        expect(share((rows) => rows.at(-2)!.includes('r'))).toBeGreaterThan(0.9);
        for (const [cap, odds] of [
            ['l', 0.56],
            ['r', 0.24],
            ['o', 0.2]
        ] as const)
            expect(
                share((rows) => tip(rows) === cap),
                cap
            ).toBeCloseTo(odds, 0.9);
        expect(share(shoulder)).toBeGreaterThan(0.3);
    });

    it('holds a point or a jewel between two sides that open upward, a plain stroke between two others only', () => {
        for (const crown of [...inStyle('ascii'), ...inStyle('mixed')]) {
            const text = written(crown).slice(-3);
            expect(GLYPHS.crownSides).toContain(`${text[0]}${text[2]}`);
            if (text[1] === '|') expect(text).toBe('\\|/');
            const jewels = crown.marks.filter(({ jewel }) => jewel).map(({ character }) => character);
            expect(jewels.join('')).toBe(GLYPHS.crownJewel.includes(text[1]!) ? text[1] : '');
        }
    });

    it('says how high it rises, leaning as it does: over all it draws, and hardly more', () => {
        for (const crown of crowns) {
            const { pixels, solid, marks, lean } = crown;
            const drawn = solid
                ? solid.faces.flatMap(({ points }) => points.map(([x, y]) => [x - solid.wide / 2, solid.high - y]))
                : (pixels?.rows ?? []).flatMap((row, y, { length }) =>
                      Array.from(row).flatMap((letter, x) =>
                          letter === '.' ? [] : [0, 1].map((side) => [x + side - row.length / 2, length - y])
                      )
                  );
            const points = [
                ...drawn.map(([x = 0, y = 0]) => [x * CROWN.pixel, y * CROWN.pixel]),
                // A capital of the mono font, 0.6 em wide and 0.7 em high
                ...marks.map(({ x, y }) => [x + 0.3 * CROWN.font, y + 0.7 * CROWN.font])
            ];
            const turn = (lean * Math.PI) / 180;
            const top = Math.max(...points.map(([x = 0, y = 0]) => x * Math.sin(turn) + y * Math.cos(turn)));
            const over = riseOf(crown) - (0.5 - FOOT.down + top);
            expect([over > -1e-9, over < 0.2], `${styleOf(crown)} ${over}`).toEqual([true, true]);
        }
    });

    it('glints on two or three of its tips, each at times of its own', () => {
        for (const { glints, marks, pixels, solid } of crowns) {
            expect([2, 3]).toContain(glints.length);
            expect(new Set(glints.map(({ x }) => x)).size).toBe(glints.length);
            expect(new Set(glints.map(({ every, since }) => every - since)).size).toBe(glints.length);
            const drawn = marks.length ? undefined : (solid?.high ?? pixels?.rows.length);
            const top = drawn ? drawn * CROWN.pixel : 0.8;
            for (const { x, y, every, since } of glints) {
                expect(Math.abs(x)).toBeLessThan(0.6);
                expect(y).toBeGreaterThan(0.2);
                expect(y).toBeLessThan(top);
                expect(every).toBeGreaterThanOrEqual(4);
                expect(since).toBeLessThan(every);
            }
        }
    });

    it('goes on glinting where it was when it is drawn again, as its fish turns', () => {
        const glint = { every: 5, since: 1.5 };
        expect([0, 1, 3.4, 3.6, 13.5].map((seconds) => Number(elapsed(glint, seconds).toFixed(2)))).toEqual([
            1.5, 2.5, 4.9, 0.1, 0
        ]);
    });
});
