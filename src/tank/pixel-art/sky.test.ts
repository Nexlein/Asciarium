// The arrival's sky in pixels (src/tank/pixel-art/sky.ts).
import { describe, expect, it } from 'vitest';
import { isDrawing } from '../../../tests/fixtures.ts';
import { seeded } from '../world/chance.ts';
import { RAINBOW, drawBird, drawCloud } from '../world/sky/sky-shapes.ts';
import { bird, cloud, drop, meteor, rainbow, round } from './sky.ts';
import type { Rows } from './rows.ts';

const SEEDS = Array.from({ length: 80 }, (_, at) => at + 1);
/** How many of a drawing's pixels are not clear. */
const lit = (rows: Rows) => rows.join('').replaceAll('.', '').length;
const disc = (radius: number) => (x: number, y: number) => Math.hypot(x, y) <= radius;

describe('the sky in pixels', () => {
    it.each(
        Object.entries({
            cloud: (seed: number) => cloud(drawCloud(seeded(seed), 1 + (seed % 6), 1)),
            bird: (seed: number) => bird(drawBird(seeded(seed), 0.75 + (seed % 4) / 4)),
            meteor: (seed: number) => meteor(seeded(seed), 1)
        })
    )('is a whole drawing, seldom twice alike: %s', (_name, make) => {
        const drawn = SEEDS.map((seed) => {
            const rows = make(seed);
            expect(isDrawing(rows)).toBe(true);
            return rows.join('/');
        });
        expect(new Set(drawn).size).toBeGreaterThan(SEEDS.length / 4);
    });

    it('lights a cloud on its top and shades its foot, with no hole between', () => {
        for (const seed of SEEDS) {
            const rows = cloud(drawCloud(seeded(seed), 4, 1));
            for (let x = 2; x < rows[0]!.length - 2; x++) {
                const column = rows.map((row) => row[x]).join('');
                expect(column).toMatch(/^\.*l+o*d*\.*$/);
            }
        }
    });

    it('leans a drop as the rain slants, longer or shorter, straight down without wind', () => {
        for (const seed of SEEDS) {
            const straight = drop(seeded(seed), 1, 0);
            expect(new Set(straight)).toEqual(new Set(['o']));
            const leaning = drop(seeded(seed), 3, 0.35);
            expect(isDrawing(leaning)).toBe(true);
            // A pixel a row, further right further down, the other way against the wind
            const places = leaning.map((row) => row.indexOf('o'));
            expect(lit(leaning)).toBe(leaning.length);
            expect(places).toEqual(places.toSorted((a, b) => a - b));
            expect(places.at(-1)).toBeGreaterThan(places[0]!);
            const against = drop(seeded(seed), 3, -0.35).map((row) => row.indexOf('o'));
            expect(against).toEqual(against.toSorted((a, b) => b - a));
        }
        expect(new Set(SEEDS.map((seed) => drop(seeded(seed), 1, 0).length)).size).toBe(5);
    });

    it('thins a shooting star’s tail away from its head', () => {
        const [far, close] = [0, 0.5].map((from) =>
            SEEDS.reduce((sum, seed) => {
                const rows = meteor(seeded(seed), 1);
                const tail = rows[Math.floor(rows.length / 2)]!.slice(0, -rows.length);
                const half = tail.slice(tail.length * from, tail.length * (from + 0.5));
                return sum + lit([half]) / half.length;
            }, 0)
        );
        expect(close!).toBeGreaterThan(1.3 * far!);
    });

    it('draws a round shape in its box, what is marked in another tone, inside it alone', () => {
        const rows = round(disc(1), 20, { isIn: disc(0.5), tone: 'd' });
        expect(rows).toHaveLength(20);
        expect(rows[0]!).toHaveLength(20);
        expect(rows[10]).toMatch(/^o+d+o+$/);
        expect(rows[0]).toMatch(/^\.+o+\.+$/);
        expect(rows.toReversed()).toEqual([...rows]);
        // A mark past the shape shows nothing
        expect(lit(round(disc(0.4), 20, { isIn: disc(1), tone: 'l' }))).toBeLessThan(lit(rows) / 3);
    });

    it('arches a rainbow, a path for each colour, side by side, the red outside', () => {
        const bands = rainbow(50, 3);
        expect(bands.map(({ colour }) => colour)).toEqual([...RAINBOW]);
        const taken = new Set<string>();
        const tops = bands.map(({ d }) => {
            let top = Infinity;
            for (const [, x, y, long] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
                for (let at = Number(x); at < Number(x) + Number(long); at++) {
                    expect(taken.has(`${at} ${y}`)).toBe(false);
                    taken.add(`${at} ${y}`);
                    expect(at).toBeGreaterThanOrEqual(0);
                    expect(at).toBeLessThan(100);
                }
                top = Math.min(top, Number(y));
            }
            return top;
        });
        expect(tops).toEqual(tops.toSorted((a, b) => b - a));
        expect(tops.at(-1)).toBe(0);
    });
});
