import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { CROWN, drawCrown } from './crown.ts';
import type { Crown } from './crown.ts';

const crowns = Array.from({ length: 600 }, (_, seed) => drawCrown(seeded(seed)));
/** What a crown is drawn in: pixels alone, characters alone, or both. */
const styleOf = ({ pixels, marks }: Crown) => (!pixels ? 'ascii' : marks.length > 0 ? 'mixed' : 'pixel');
const inStyle = (style: ReturnType<typeof styleOf>) => crowns.filter((crown) => styleOf(crown) === style);
const mirrored = (text: string) => Array.from(text).toReversed().join('');
/** A crown's characters, its band's first if it has one in characters. */
const written = ({ marks }: Crown) => marks.map(({ character }) => character).join('');
/** How high its pixels stand in each column, from its foot. */
const heights = (rows: readonly string[]) =>
    Array.from(rows[0]!, (_letter, x) => rows.length - rows.findIndex((row) => row[x] !== '.'));

describe("the crown of the owner's fish", () => {
    it('is the same from the same numbers, and seldom twice the same from others', () => {
        expect(drawCrown(seeded(7))).toEqual(drawCrown(seeded(7)));
        for (const [style, least] of [
            ['pixel', 120],
            ['mixed', 90],
            ['ascii', 50]
        ] as const) {
            const looks = new Set(inStyle(style).map((crown) => written(crown) + (crown.pixels?.rows.join('/') ?? '')));
            expect(looks.size, style).toBeGreaterThan(least);
        }
        expect(new Set(crowns.map(({ jewel }) => jewel)).size).toBeGreaterThan(150);
        expect(new Set(crowns.map(({ lean }) => lean)).size).toBe(10);
    });

    it('comes in pixels, in characters or in both, about as often', () => {
        for (const style of ['pixel', 'ascii', 'mixed'] as const)
            expect(inStyle(style).length / crowns.length, style).toBeCloseTo(1 / 3, 0.9);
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

    it('holds a point or a jewel between two sides that open upward, a plain stroke between two others only', () => {
        for (const crown of [...inStyle('ascii'), ...inStyle('mixed')]) {
            const text = written(crown).slice(-3);
            expect(GLYPHS.crownSides).toContain(`${text[0]}${text[2]}`);
            if (text[1] === '|') expect(text).toBe('\\|/');
            const jewels = crown.marks.filter(({ jewel }) => jewel).map(({ character }) => character);
            expect(jewels.join('')).toBe(GLYPHS.crownJewel.includes(text[1]!) ? text[1] : '');
        }
    });

    it('glints on two or three of its tips, each at times of its own', () => {
        for (const { glints, marks, pixels } of crowns) {
            expect([2, 3]).toContain(glints.length);
            expect(new Set(glints.map(({ x }) => x)).size).toBe(glints.length);
            const top = pixels && !marks.length ? pixels.rows.length * CROWN.pixel : 0.8;
            for (const { x, y, every, since } of glints) {
                expect(Math.abs(x)).toBeLessThan(0.6);
                expect(y).toBeGreaterThan(0.2);
                expect(y).toBeLessThan(top);
                expect(every).toBeGreaterThanOrEqual(4);
                expect(since).toBeLessThan(every);
            }
        }
    });
});
