import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import { facetsOf } from './facets.ts';
import { lightOf } from './light.ts';
import type { Face, Point } from './solids.ts';
import type { Paint } from './tones.ts';

const LIGHT = lightOf(1);
const paint = (h: number, more: Partial<Paint> = {}): Paint => ({
    night: { l: 0.8, c: 0.1, h },
    day: { l: 0.5, c: 0.1, h },
    ...more
});
const PAINTS = {
    red: paint(20),
    green: paint(140),
    hole: paint(270, { flat: 2, hollow: true }),
    still: paint(20, { calm: 0 }),
    sharp: paint(20, { deep: 2 })
};
type Colour = keyof typeof PAINTS;
/** A square of ten at this column, seen from the front. */
const tile = (x: number, colour: Colour): Face<Colour> => ({
    points: [
        [x, 0, 0],
        [x + 10, 0, 0],
        [x + 10, 10, 0],
        [x, 10, 0]
    ],
    colour
});
const drawn = (...faces: Face<Colour>[]) => facetsOf(faces, PAINTS, LIGHT);

/** One that leans down, out at its top. */
const down = (colour: Colour): Face<Colour> => ({
    points: [
        [0, 0, 10],
        [10, 0, 10],
        [10, 10, 0],
        [0, 10, 0]
    ],
    colour
});
/** How light a face is drawn at night. */
const light = (face: Face<Colour>) => Number(/^oklch\((\S+)/.exec(drawn(face)[0]!.night)![1]);

describe('the facets of a low poly thing', () => {
    it('hold in one path what is of one tone, side by side', () => {
        const [first, ...others] = drawn(tile(0, 'red'), tile(10, 'green'), tile(20, 'red'));
        expect(others).toHaveLength(1);
        expect(first!.d).toBe('M0 0L10 0L10 10L0 10zM20 0L30 0L30 10L20 10z');
    });

    it('stay in the order they are painted: over what lies under them', () => {
        const paths = drawn(tile(0, 'red'), tile(5, 'green'), tile(8, 'red'), tile(30, 'red'));
        expect(paths.map(({ d }) => d.split('z').length - 1)).toEqual([1, 1, 2]);
        expect(paths[0]!.night).toBe(paths[2]!.night);
        expect(paths[1]!.night).not.toBe(paths[0]!.night);
    });

    it('go the same way round, so two in one path never hollow each other', () => {
        const back = tile(0, 'red');
        const [path] = drawn({ ...back, points: back.points.toReversed() }, tile(10, 'red'));
        const ways = path!.d
            .split('z')
            .filter(Boolean)
            .map((each) => {
                const points = each
                    .slice(1)
                    .split('L')
                    .map((at) => at.split(' ').map(Number));
                return points.reduce((sum, [x, y], at) => {
                    const [nextX, nextY] = points[(at + 1) % points.length]!;
                    return sum + x! * nextY! - nextX! * y!;
                }, 0);
            });
        expect(ways).toEqual([200, 200]);
    });

    it('take their tone from the light, unless their colour is held at one, and a jaw stays a jaw', () => {
        const up: Point[] = [
            [0, 0, 0],
            [10, 0, 0],
            [10, 10, 10],
            [0, 10, 10]
        ];
        const [lit, flat] = [drawn({ points: up, colour: 'red' }), drawn(tile(0, 'red'))];
        expect(lit[0]!.night).not.toBe(flat[0]!.night);
        expect(drawn({ points: up, colour: 'hole' })[0]!.night).toBe(drawn(tile(0, 'hole'))[0]!.night);
        expect(drawn(tile(0, 'red'), { ...tile(10, 'red'), jaw: true }).map(({ jaw }) => jaw)).toEqual([false, true]);
    });

    it('take a calm colour’s tones nearer one another, a deep one’s further apart', () => {
        // Held at one tone, whichever way it leans
        expect(light(down('still'))).toBe(light(tile(0, 'still')));
        expect(light(down('red'))).toBeLessThan(0.8);
        expect(0.8 - light(down('sharp'))).toBeCloseTo(2 * (0.8 - light(down('red'))), 2);
    });

    it('have a colour for each theme, and a share of the text in forced colours, none for a hole', () => {
        const [red] = drawn(tile(0, 'red'));
        expect(red!.night).toMatch(/^oklch\(0\.8/);
        expect(red!.day).toMatch(/^oklch\(0\.5/);
        expect(red!.ink).toBeGreaterThan(50);
        expect(red!.ink).toBeLessThanOrEqual(100);
        expect(drawn(tile(0, 'hole'))[0]!.ink).toBe(0);
    });

    it('paint what the faces do, whatever they are: the last face over a point gives it its colour', () => {
        const random = seeded(9);
        const faces = Array.from({ length: 40 }, () =>
            tile(Math.floor(random() * 80), random() < 0.5 ? 'red' : 'green')
        );
        const paths = drawn(...faces);
        expect(paths.length).toBeLessThan(faces.length);
        const top = (colour: Colour) => drawn(tile(0, colour))[0]!.night;
        for (let x = 0.5; x < 90; x++) {
            const over = faces.findLast(({ points }) => points[0]![0] < x && points[1]![0] > x);
            const path = paths.findLast(({ d }) =>
                [...d.matchAll(/M(\S+) 0L(\S+) 0/g)].some(([, from, to]) => Number(from) < x && Number(to) > x)
            );
            expect(path?.night).toBe(over && top(over.colour));
        }
    });
});
