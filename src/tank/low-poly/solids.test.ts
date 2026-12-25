import { describe, expect, it } from 'vitest';
import { seeded } from '../world/chance.ts';
import {
    above,
    acrossAt,
    areApart,
    boundsOf,
    cap,
    clockwise,
    facesOf,
    limb,
    mesh,
    near,
    overlap,
    quad,
    ring,
    slice
} from './solids.ts';
import type { Point } from './solids.ts';

const flat = (...points: [number, number][]): Point[] => points.map(([x, y]) => [x, y, 0]);
const SQUARE = flat([0, 0], [10, 0], [10, 10], [0, 10]);
/** An arrow head, hollow behind. */
const HOLLOW = flat([0, 0], [10, 5], [0, 10], [4, 5]);
/** How much of the drawing these shapes cover, the shoelace way. */
const area = (shapes: readonly (readonly Point[])[]) =>
    shapes.reduce((sum, points) => {
        const twice = points.reduce((all, [x, y], at) => {
            const [nextX, nextY] = points[(at + 1) % points.length]!;
            return all + x * nextY - nextX * y;
        }, 0);
        return sum + Math.abs(twice) / 2;
    }, 0);
const pairs = <T>(list: readonly T[]) => list.flatMap((a, at) => list.slice(at + 1).map((b) => [a, b] as const));

describe('low poly solids', () => {
    it('cuts an outline in triangles that cover it all, once, whatever lies inside it, hollow or not', () => {
        const random = seeded(3);
        for (let round = 0; round < 60; round++) {
            const inside = Array.from({ length: round % 6 }, (): Point => [
                1 + random() * 8,
                1 + random() * 8,
                random()
            ]);
            const shapes = mesh(SQUARE, inside);
            expect(area(shapes)).toBeCloseTo(100);
            for (const [a, b] of pairs(shapes)) expect(overlap(a, b)).toBe(false);
        }
        // Eight corners on one circle: any cut of them serves, and one only is made
        const round = ring(random, [0, 0, 0], { across: 5, sides: 8 });
        expect(area(mesh(round, []))).toBeCloseTo(area([round]));
        expect(area(mesh(HOLLOW, []))).toBeCloseTo(area([HOLLOW]));
        expect(mesh(HOLLOW, [])).toHaveLength(2);
    });

    it('cuts any outline that does not cross itself, however hollow, and leaves out a point outside it', () => {
        const random = seeded(8);
        for (let round = 0; round < 400; round++) {
            // Points round a middle, some near it: a star, dented
            const outline = ring(random, [0, 0, 0], { across: 10, sides: 5 + (round % 7), stray: 0.8 });
            const inside = Array.from({ length: round % 4 }, (): Point => [random() * 2 - 1, random() * 2 - 1, 1]);
            const shapes = mesh(round % 2 ? outline : outline.toReversed(), inside);
            expect(area(shapes), String(round)).toBeCloseTo(area([outline]));
            for (const [a, b] of pairs(shapes)) expect(overlap(a, b), String(round)).toBe(false);
            const used = new Set(shapes.flat());
            for (const point of [...outline, ...inside]) expect(used.has(point), String(round)).toBe(true);
        }
        expect(mesh(SQUARE, [[20, 5, 1]])).toEqual(mesh(SQUARE, []));
    });

    it('folds a side where a point lies on it, and cuts no line of an outline as a shape', () => {
        // On the way across the square, then in the middle of a side of it
        for (const point of [[5, 5, 1] as const, [5, 0, 1] as const]) {
            const outline = point[1] ? SQUARE : SQUARE.toSpliced(1, 0, point);
            const shapes = mesh(outline, point[1] ? [point] : []);
            expect(shapes.every((shape) => area([shape]) > 1)).toBe(true);
            expect(area(shapes)).toBeCloseTo(100);
            expect(shapes.flat()).toContain(point);
        }
    });

    it('keeps every point inside, on a side by a hair or in a line with others, and leaves no flat triangle', () => {
        // Its middle on the side its first cut makes, where rounding puts it off both triangles
        const small = ring(() => 0.5, [8.1, 2.3, 0], { across: 4, sides: 4 });
        const cases: [readonly Point[], Point[]][] = [
            [small, [[8.1, 2.3, 3]]],
            [
                SQUARE,
                [
                    [3, 3, 1],
                    [2, 2, 1],
                    [7, 7, 1]
                ]
            ],
            [
                SQUARE,
                [
                    [5, 5, 1],
                    [5, 2, 1],
                    [5, 8, 1],
                    [2, 5, 1]
                ]
            ]
        ];
        for (const [outline, inside] of cases) {
            const shapes = mesh(outline, inside);
            expect(area(shapes)).toBeCloseTo(area([outline]));
            for (const shape of shapes) expect(area([shape])).toBeGreaterThan(0.1);
            for (const point of inside) expect(shapes.flat()).toContain(point);
        }
    });

    it('cuts a round of any size: corners on one circle are not turned for ever', () => {
        for (const across of [0.5, 20, 85, 200, 5000])
            for (const sides of [4, 6, 9, 12]) {
                const round = ring(() => 0.5, [0, 0, 0], { across, sides });
                const shapes = mesh(round, []);
                expect(shapes).toHaveLength(sides - 2);
                expect(area(shapes) / area([round])).toBeCloseTo(1);
            }
    });

    it('cuts as few long thin triangles as it can: the shorter way across', () => {
        const long = flat([0, 0], [10, 1], [20, 0], [10, -1]);
        for (const shape of mesh(long, [])) expect(shape).toEqual(expect.arrayContaining([long[1], long[3]]));
    });

    it('tells shapes that lie one over the other from those side by side', () => {
        const right = flat([10, 0], [20, 0], [20, 10], [10, 10]);
        expect(overlap(SQUARE, right)).toBe(false);
        expect(overlap(SQUARE, flat([9, 5], [15, 0], [15, 10]))).toBe(true);
        expect(overlap(SQUARE, flat([4, 4], [6, 4], [5, 6]))).toBe(true);
        // What rounding takes, no more
        expect(overlap(SQUARE, flat([9.99, 0], [20, 0], [20, 10]))).toBe(false);
    });

    it('puts a box round places, and tells two that stand side by side', () => {
        const box = boundsOf([
            [3, -2],
            [-1, 4, 9],
            [2, 7]
        ]);
        expect(box).toEqual([-1, -2, 3, 7]);
        // To its left, to its right, over it and under it, touching by a hair; then over a corner of it
        for (const other of [
            [-5, 0, -0.99, 5],
            [2.99, 0, 5, 5],
            [0, -9, 2, -1.99],
            [0, 6.99, 2, 9]
        ] as const) {
            expect(areApart(box, other), String(other)).toBe(true);
            expect(areApart(other, box), String(other)).toBe(true);
        }
        expect(areApart(box, [2, 6, 9, 9])).toBe(false);
    });

    it('goes across a line at each of its points, one long, at its bends between its two ways', () => {
        const line = [
            [0, 0],
            [10, 0],
            [10, 10]
        ] as const;
        expect(acrossAt(line, 0)).toEqual([-0, 1]);
        expect(acrossAt(line, 2)).toEqual([-1, 0]);
        const [x, y] = acrossAt(line, 1);
        expect([x, y]).toEqual([expect.closeTo(-Math.SQRT1_2), expect.closeTo(Math.SQRT1_2)]);
        expect(
            acrossAt(
                [
                    [4, 4],
                    [4, 4]
                ],
                0
            ).every(Number.isFinite)
        ).toBe(true);
    });

    it('raises a cut stone from a ring, a limb from a line, its ridge out of its middle', () => {
        const stone = cap(ring(seeded(1), [0, 0, 0], { across: 5, down: 3, sides: 6 }), [0, 0, 2]);
        expect(stone).toHaveLength(6);
        expect(stone.every((points) => points.some(([, , z]) => z === 2))).toBe(true);
        const arm = limb(
            [
                [0, 0],
                [10, 0],
                [20, 0]
            ],
            [2, 2, 1],
            0.5
        );
        expect(arm).toHaveLength(8);
        // 10 by 4, then 10 by 4 to 2
        expect(area(arm)).toBeCloseTo(70);
        expect(Math.max(...arm.flat().map(([, , z]) => z))).toBe(1);
        for (const [, y, z] of arm.flat()) expect(z === 0).toBe(y !== 0);
    });

    it('strays from a round, and from a point, as far as told', () => {
        const random = seeded(5);
        const far = ring(random, [1, 1, 4], { across: 10, sides: 200, stray: 0.1 }).map(([x, y]) =>
            Math.hypot(x - 1, y - 1)
        );
        expect(Math.min(...far)).toBeGreaterThanOrEqual(9);
        expect(Math.max(...far)).toBeLessThanOrEqual(11);
        expect(Math.max(...far) - Math.min(...far)).toBeGreaterThan(1.5);
        for (let i = 0; i < 100; i++)
            for (const each of near(random, [0, 0, 0], 1)) expect(Math.abs(each)).toBeLessThanOrEqual(1);
    });

    it('leaves out the faces seen edge on, and turns any the same way round', () => {
        expect(facesOf('bone', [SQUARE, flat([0, 0], [5, 5], [10, 10])])).toEqual([{ points: SQUARE, colour: 'bone' }]);
        expect(clockwise(SQUARE)).toEqual(SQUARE);
        expect(clockwise(SQUARE.toReversed())).toEqual(SQUARE);
    });

    it('cuts a drawing at its columns, each face still in its plane, nothing lost', () => {
        // A roof that rises to the viewer as it goes right
        const roof = quad([0, 0, 0], [12, 0, 6], [12, 4, 6], [0, 4, 0]);
        const faces = facesOf('roof', roof);
        const parts = [0, 4, 8].map((from) => slice(faces, from, from + 4));
        expect(parts.map((part) => area(part.map(({ points }) => points)))).toEqual(
            [16, 16, 16].map(() => expect.closeTo(16))
        );
        parts.forEach((part, at) => {
            for (const [x, , z] of part.flatMap(({ points }) => points)) {
                expect(x).toBeGreaterThanOrEqual(0);
                expect(x).toBeLessThanOrEqual(4);
                expect(z).toBeCloseTo((x + at * 4) / 2);
            }
        });
        expect(slice([{ ...faces[0]!, jaw: true }], 0, 4)[0]!.jaw).toBe(true);
        expect(slice(faces, 20, 24)).toEqual([]);
    });

    it('cuts a drawing flat along a line, each face still in its plane, nothing under it', () => {
        // A slope that comes to the viewer as it goes down, half of it under the line
        const slope = facesOf('slope', quad([0, 0, 0], [6, 0, 0], [6, 8, 4], [0, 8, 4]));
        const kept = above(
            [
                ...slope,
                ...facesOf('under', [
                    [
                        [0, 5, 0],
                        [6, 5, 0],
                        [3, 8, 0]
                    ]
                ])
            ],
            4
        );
        expect(kept.map(({ colour }) => colour)).toEqual(['slope', 'slope']);
        expect(area(kept.map(({ points }) => points))).toBeCloseTo(24);
        for (const [, y, z] of kept.flatMap(({ points }) => points)) {
            expect(y).toBeLessThanOrEqual(4);
            expect(z).toBeCloseTo(y / 2);
        }
        expect(above(slope, 8)).toEqual(slope);
    });
});
