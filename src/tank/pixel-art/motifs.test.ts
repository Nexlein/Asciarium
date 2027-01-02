import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { BUBBLE_LINE, bubble, crumb, pop, shred, speck, star, starRound } from './motifs.ts';
import { PIXEL } from './rows.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

describe('the tank’s pixel motifs', () => {
    it('draws a speck of snow in its character’s place, a pixel or two', () => {
        const specks = new Set(SEEDS.map((seed) => speck(seeded(seed)).join('/')));
        expect(specks).toEqual(new Set(['o', 'oo', 'o/o']));
    });

    it('draws a bubble round, a pixel at first, its rim wider as it grows, lit at its top left', () => {
        expect(bubble(0)).toEqual(['o']);
        for (const radius of [1, 2, 3]) {
            const rows = bubble(radius);
            expect(isDrawing(rows)).toBe(true);
            expect(rows).toHaveLength(2 * radius + 1);
            // Round: the same turned a quarter, light aside
            const plain = rows.map((row) => row.replaceAll('l', 'o'));
            const turned = plain.map((_, x) => plain.map((row) => row[x]).join(''));
            expect(turned).toEqual(plain);
            // Open in its middle, lit only above and left of it
            expect(rows[radius]![radius]).toBe('.');
            rows.forEach((row, y) =>
                Array.from(row).forEach((ch, x) => {
                    if (ch === 'l') expect(x < radius && y < radius).toBe(true);
                })
            );
        }
    });

    it('grows a bubble as tall as its character at most, to a pixel, so it keeps clear of the bar as its character does', () => {
        // The biggest round character's twin, @, two characters a pixel more
        // (src/tank/draw/water/bubbles-and-crumbs.ts)
        const biggest = bubble(Math.floor((GLYPHS.round.length - 1) / 2));
        expect(Math.abs(biggest.length * PIXEL - BUBBLE_LINE)).toBeLessThanOrEqual(PIXEL / 2);
        expect(bubble(20)).toEqual(biggest);
    });

    it('pops into sparks round where the bubble was, straight or slanted', () => {
        const pops = new Set(SEEDS.map((seed) => pop(seeded(seed)).join('/')));
        expect(pops.size).toBe(2);
        for (const drawn of pops) {
            const rows = drawn.split('/');
            expect(isDrawing(rows)).toBe(true);
            expect(rows[2]![2]).toBe('.');
        }
    });

    it('draws a shred of weed as a line three to six pixels long that winds, unbroken, in many shapes', () => {
        const shapes = new Set<string>();
        for (const seed of SEEDS) {
            const rows = shred(seeded(seed));
            expect(isDrawing(rows)).toBe(true);
            expect(rows[0]!.length).toBeGreaterThanOrEqual(3);
            expect(rows[0]!.length).toBeLessThanOrEqual(6);
            // One pixel a column, each a row off the one before it at most
            const line = Array.from(rows[0]!, (_, x) => rows.flatMap((row, y) => (row[x] === '.' ? [] : [y])));
            for (const [x, lit] of line.entries()) {
                expect(lit).toHaveLength(1);
                if (x > 0) expect(Math.abs(lit[0]! - line[x - 1]![0]!)).toBeLessThanOrEqual(1);
            }
            shapes.add(rows.join('/'));
        }
        expect(shapes.size).toBeGreaterThan(40);
    });

    it('draws a crumb of food as one to four pixels held together, three across at most, in its own shapes', () => {
        const shapes = new Set<string>();
        for (const seed of SEEDS) {
            const rows = crumb(seeded(seed));
            expect(isDrawing(rows)).toBe(true);
            expect(rows.length).toBeLessThanOrEqual(3);
            expect(rows[0]!.length).toBeLessThanOrEqual(3);
            const lit = rows.flatMap((row, y) =>
                Array.from(row).flatMap((pixel, x) => (pixel === '.' ? [] : [[x, y]]))
            );
            expect(lit.length).toBeGreaterThanOrEqual(1);
            expect(lit.length).toBeLessThanOrEqual(4);
            // Held together: each lit pixel touches another, side by side or corner to corner
            if (lit.length > 1)
                for (const [x, y] of lit)
                    expect(
                        lit.some(([u, v]) => (u !== x || v !== y) && Math.abs(u! - x!) <= 1 && Math.abs(v! - y!) <= 1)
                    ).toBe(true);
            // No empty row or column round it: it stands in its character's place
            expect(rows.some((row) => row[0] !== '.')).toBe(true);
            expect(rows[0]).not.toMatch(/^\.+$/);
            expect(rows.at(-1)).not.toMatch(/^\.+$/);
            shapes.add(rows.join('/'));
        }
        expect(shapes.size).toBeGreaterThan(6);
    });

    it('draws a star the same however it is turned, a lit point or one with arms as long as told', () => {
        const SHAPES = [1, 2, 3, 3];
        for (const [arms, shapes] of SHAPES.entries()) {
            const drawn = new Set<string>();
            for (let seed = 1; seed <= 60; seed++) {
                const rows = star(seeded(seed), arms);
                expect(isDrawing(rows, 'ol')).toBe(true);
                expect(rows).toHaveLength(2 * arms + 1);
                expect(rows[arms]![arms]).toBe('l');
                expect(rows.map((_, x) => rows.map((row) => row[x]).join(''))).toEqual([...rows]);
                expect(rows.toReversed()).toEqual([...rows]);
                drawn.add(rows.join('/'));
            }
            expect(drawn.size, `${arms}`).toBe(shapes);
        }
    });

    it('draws a star about as wide as told, a point at the least', () => {
        for (let radius = 0; radius < 12; radius += 0.3) {
            const across = starRound(seeded(1), radius).length * PIXEL;
            expect(Math.abs(across - Math.max(2 * radius, PIXEL)), `${radius}`).toBeLessThanOrEqual(PIXEL + 1e-9);
        }
    });
});
