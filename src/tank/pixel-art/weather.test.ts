// The weather at the surface in pixels (src/tank/pixel-art/weather.ts).
import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { floe, ring } from './weather.ts';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

describe('the weather in pixels', () => {
    it('draws a ring on the water flat, closed all round, open in its middle, lit along its far side', () => {
        for (let radius = 1; radius <= 14; radius++) {
            const rows = ring(radius);
            expect(isDrawing(rows)).toBe(true);
            const [wide, high] = [rows[0]!.length, rows.length];
            expect(wide).toBe(2 * Math.max(radius, 2) + 1);
            expect(high).toBeLessThanOrEqual(5);
            const middle = Math.floor(high / 2);
            expect(rows[middle]![Math.floor(wide / 2)]).toBe('.');
            // A pixel above its middle and one under in every column, the ends aside
            for (let x = 1; x < wide - 1; x++) {
                const column = rows.map((row) => row[x]).join('');
                expect(column.slice(0, middle + 1)).toMatch(/l/);
                expect(column.slice(middle)).toMatch(/o/);
            }
        }
    });

    it('draws a floe with snow on its top and a foot in shade, uneven, shallow at its sides, each its own', () => {
        const drawn = SEEDS.map((seed) => {
            const [wide, high] = [30 + (seed % 40), 6 + (seed % 5)];
            const rows = floe(seeded(seed), wide, high);
            expect(isDrawing(rows)).toBe(true);
            expect(rows).toHaveLength(high);
            expect(rows[0]).toBe('l'.repeat(wide));
            const depths = Array.from({ length: wide }, (_, x) => rows.filter((row) => row[x] !== '.').length);
            depths.forEach((depth, x) => expect(rows[depth - 1]![x]).toBe('d'));
            // No hole: each column is filled down to its foot
            depths.forEach((depth, x) => expect(rows.slice(0, depth).every((row) => row[x] !== '.')).toBe(true));
            expect(Math.max(depths[0]!, depths.at(-1)!)).toBe(2);
            expect(Math.max(...depths)).toBeGreaterThan(3);
            return rows.join('/');
        });
        expect(new Set(drawn).size).toBe(drawn.length);
    });
});
