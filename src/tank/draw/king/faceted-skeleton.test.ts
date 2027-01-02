import { describe, expect, it } from 'vitest';
import type { Face, Point } from '../../low-poly/solids.ts';
import { seeded } from '../../world/chance.ts';
import { bonePaints, drawFacetedSkeleton } from './faceted-skeleton.ts';
import { CELL, HIGH } from './skeleton.ts';

const RIBS = [0.5, 0.8, 1, 0.9];
const skeletons = Array.from({ length: 400 }, (_, seed) => drawFacetedSkeleton(RIBS, seeded(seed)));
type Skeleton = (typeof skeletons)[number];
const SPINE = HIGH / 2;
/** Where its skull starts. */
const SKULL = 6 * CELL;

/** The whole drawing, its characters' parts side by side. */
const whole = ({ cells }: Skeleton): Face[] =>
    cells.flatMap(({ faces }, at) =>
        faces.map(({ points, ...face }) => ({
            ...face,
            points: points.map(([x, y, z]): Point => [x + at * CELL, y, z])
        }))
    );
/** Whether a point lies in a shape that is not hollow, a hair out of it too. */
function covers(points: readonly Point[], x: number, y: number): boolean {
    const sides = points.map(([ax, ay], at) => {
        const [bx, by] = points[(at + 1) % points.length]!;
        return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / (Math.hypot(bx - ax, by - ay) || 1);
    });
    return sides.every((side) => side > -0.02) || sides.every((side) => side < 0.02);
}
/** What shows at this point: the face painted last there. */
const shown = (faces: readonly Face[], x: number, y: number) => faces.findLast(({ points }) => covers(points, x, y));
/** The top and the bottom of these faces at a column. */
function span(faces: readonly Face[], x: number): { top: number; bottom: number } {
    const crossed = faces.flatMap(({ points }) =>
        points.flatMap(([ax, ay], at) => {
            const [bx, by] = points[(at + 1) % points.length]!;
            return ax !== bx && Math.min(ax, bx) <= x && Math.max(ax, bx) >= x
                ? [ay + ((by - ay) * (x - ax)) / (bx - ax)]
                : [];
        })
    );
    return { top: Math.min(...crossed), bottom: Math.max(...crossed) };
}
const high = (faces: readonly Face[], x: number) => {
    const { top, bottom } = span(faces, x);
    return bottom - top;
};
const of = (faces: readonly Face[], ...colours: string[]) => faces.filter(({ colour }) => colours.includes(colour));
const ways = (seen: (faces: Face[]) => unknown) =>
    new Set(skeletons.map((each) => JSON.stringify(seen(whole(each))))).size;
const some = skeletons.slice(0, 40);
/** Whether a face lies over the spine. */
const isOver = ({ points }: Face) => points.reduce((sum, [, y]) => sum + y, 0) / points.length < SPINE;

describe("the skeleton of the owner's fish in low poly", () => {
    it('is the same from the same numbers, and never twice the same from others', () => {
        expect(drawFacetedSkeleton(RIBS, seeded(7))).toEqual(drawFacetedSkeleton(RIBS, seeded(7)));
        expect(ways((faces) => faces)).toBe(skeletons.length);
    });

    it('is drawn over the same cells as in pixels, one part for each character of its line, none out of its own', () => {
        for (const { cells } of skeletons) {
            expect(cells).toHaveLength(9);
            for (const { wide, high: tall, faces } of cells) {
                expect([wide, tall]).toEqual([CELL, HIGH]);
                expect(faces.length).toBeGreaterThan(0);
                const points = faces.flatMap((face) => face.points);
                const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
                expect(Math.min(...xs)).toBeGreaterThanOrEqual(-1e-9);
                expect(Math.max(...xs)).toBeLessThanOrEqual(CELL + 1e-9);
                expect(Math.min(...ys)).toBeGreaterThan(0.5);
                expect(Math.max(...ys)).toBeLessThan(HIGH - 0.5);
            }
        }
    });

    it('has a spine with no gap from its tail to its skull, over its middle and under it', () => {
        for (const each of some) {
            const faces = whole(each);
            for (let x = 8; x < SKULL + 5; x += 0.5)
                for (const y of [SPINE - 0.35, SPINE + 0.35]) expect(shown(faces, x, y), `${x} ${y}`).toBeDefined();
        }
    });

    it("paints each part in the fish's own: its tail, its bones, and its eye, in the skull alone", () => {
        for (const { cells } of skeletons) {
            const parts = cells.map(({ faces }) => new Set(faces.map(({ colour }) => colour)));
            expect(parts[0]).toEqual(new Set(['tail']));
            expect(parts[1]).toEqual(new Set(['tail', 'body']));
            for (const part of parts.slice(2, 6)) expect(part).toEqual(new Set(['body']));
            expect(parts.slice(6).some((part) => part.has('eye') && part.has('socket'))).toBe(true);
        }
    });

    it('grows its ribs as long as told, a pair for each character, one the mirror of the other', () => {
        for (const { cells } of skeletons)
            for (const [at, { faces }] of cells.slice(2, 6).entries()) {
                const ys = faces.flatMap(({ points }) => points.map(([, y]) => y - SPINE));
                // A tip swept back may end in the character before its own, but for a sliver no eye sees
                const before = cells[at + 1]!.faces.flatMap(({ points }) => points.map(([, y]) => y - SPINE));
                const long = RIBS[at]! * 8;
                expect(ys.concat(before).some((y) => Math.abs(y - long) < 0.35)).toBe(true);
                expect(Math.max(...ys)).toBeLessThan(8.01);
                expect(Math.max(...ys)).toBeCloseTo(-Math.min(...ys), 5);
            }
    });

    it('stands its crown on the top of its skull, a little back, in the bone, behind its eye', () => {
        for (const each of some) {
            const faces = whole(each);
            // In em of the line, from its top: a unit is a tenth of it, the drawing's middle its own
            const [x, y] = [SKULL + each.foot.along * 10, SPINE + (each.foot.down - 0.5) * 10];
            expect(shown(faces, x, y)?.colour).toBe('body');
            const deep = y - span(faces, x).top;
            expect(deep).toBeGreaterThan(0.7);
            expect(deep).toBeLessThan(1);
            const eye = Math.min(...of(faces, 'socket').flatMap(({ points }) => points.map(([at]) => at)));
            expect(eye).toBeGreaterThan(x);
            expect(each.foot.along * 10).toBeLessThan(8);
        }
    });

    it('has a pointed skull: it only narrows to its snout, a quarter of its height gone half way', () => {
        for (const each of some) {
            const faces = whole(each).filter(({ jaw, colour }) => !jaw && colour !== 'tooth');
            const tops = [43, 45, 47, 49, 51, 53].map((x) => span(faces, x).top);
            expect(tops).toEqual(tops.toSorted((a, b) => a - b));
            const all = whole(each);
            expect(high(all, 48.5) / high(all, 42)).toBeLessThan(0.75);
            expect(high(all, 53.8)).toBeLessThan(2);
        }
    });

    it('has no water in its tail nor in its skull, its jaw shut', () => {
        for (const each of some) {
            const faces = whole(each).filter(({ colour }) => colour === 'tail' || colour === 'body');
            // Between the top and the bottom of each lobe, and of the skull but where its mouth is
            for (let x = 1; x < SKULL + 9; x += 0.7) {
                if (x > 8 && x < SKULL + 4.5) continue;
                for (const half of [faces.filter((face) => isOver(face)), faces.filter((face) => !isOver(face))]) {
                    if (half.length === 0) continue;
                    const { top, bottom } = span(half, x);
                    for (let y = top + 0.1; y < bottom; y += 0.4)
                        expect(shown(half, x, y), `${x.toFixed(1)} ${y.toFixed(1)}`).toBeDefined();
                }
            }
        }
    });

    it('bows its back out or in, as often, its gill as its back', () => {
        const backs = skeletons.map((each) => {
            const corners = of(whole(each), 'body').flatMap(({ points }) =>
                points.filter(([x, y]) => x > SKULL - 0.01 && y < SPINE - 6.5).map(([x]) => x)
            );
            const crease = of(whole(each), 'crease').flatMap(({ points }) => points);
            const far = Math.min(...crease.map(([, y]) => y));
            const near = Math.max(...crease.filter(([, y]) => y < SPINE).map(([, y]) => y));
            const start = (row: number) =>
                Math.min(...crease.filter(([, y]) => Math.abs(y - row) < 0.01).map(([x]) => x));
            return { corner: Math.min(...corners) - SKULL, gill: Math.sign(start(far) - start(near)) };
        });
        // In, its corners are the furthest back of it
        const inward = backs.filter(({ corner }) => corner < 1);
        expect(inward.length / backs.length).toBeGreaterThan(0.4);
        expect(inward.length / backs.length).toBeLessThan(0.6);
        expect(new Set(inward.map(({ gill }) => gill))).toEqual(new Set([-1]));
        expect(new Set(backs.filter((back) => !inward.includes(back)).map(({ gill }) => gill))).toEqual(new Set([1]));
    });

    it('opens its jaw as it eats: what lies ahead of the corner of its mouth, joined to its cheek there', () => {
        for (const { cells } of skeletons) {
            const [first] = cells;
            const corner = first!.hinge;
            cells.forEach(({ hinge }, at) => {
                expect(hinge[0]).toBeCloseTo(corner[0] - at * CELL);
                expect(hinge[1]).toBe(corner[1]);
            });
            const faces = cells.flatMap(({ faces: own }, at) =>
                own.filter(({ jaw }) => jaw).map(({ points }) => points.map(([x, y]) => [x + at * CELL, y] as const))
            );
            const points = faces.flat();
            expect(Math.max(...points.map(([x]) => x))).toBeGreaterThan(51);
            // Under the mouth, and it reaches back to its corner, no further: its throat stays
            expect(Math.min(...points.map(([, y]) => y))).toBeGreaterThan(SPINE + 0.9);
            expect(Math.min(...points.map(([x]) => x))).toBeCloseTo(corner[0]);
            expect(points.some(([x, y]) => Math.hypot(x - corner[0], y - corner[1]) < 0.01)).toBe(true);
            // Bone alone moves
            expect(
                cells.flatMap(({ faces: own }) => own.filter(({ jaw }) => jaw).map(({ colour }) => colour))
            ).not.toContain('socket');
        }
    });

    it('sets its eye in the bone, no water by its socket, and its ember in its socket', () => {
        for (const each of some) {
            const faces = whole(each);
            const bone = faces.filter(({ colour }) => colour === 'body');
            for (const [x, y] of of(faces, 'socket').flatMap(({ points }) => points))
                expect(shown(bone, x, y), `${x} ${y}`).toBeDefined();
            const socket = of(faces, 'socket');
            for (const [x, y] of of(faces, 'eye').flatMap(({ points }) => points))
                expect(shown(socket, x, y)).toBeDefined();
        }
    });

    it('hangs its teeth from the bone in most of its mouths, none in the others', () => {
        const toothed = skeletons.filter((each) => of(whole(each), 'tooth').length > 0);
        expect(toothed.length / skeletons.length).toBeCloseTo(0.7, 0.9);
        for (const each of toothed) {
            const faces = whole(each);
            const bone = faces.filter(({ colour, jaw }) => colour === 'body' && !jaw);
            for (const { points } of of(faces, 'tooth')) {
                const [x, y] = points.toSorted((a, b) => a[1] - b[1])[0]!;
                expect(shown(bone, x, y - 0.1)).toBeDefined();
            }
        }
    });

    it('draws each of its features many ways, none from a list: its tail, its ribs, its gill, its eye, its mouth', () => {
        for (const colour of ['tail', 'crease', 'eye', 'socket']) expect(ways((faces) => of(faces, colour))).toBe(400);
        expect(ways((faces) => faces.filter(({ jaw }) => jaw))).toBe(400);
        const slits = skeletons.filter(({ cells }) => {
            const xs = cells.flatMap(({ faces }, at) =>
                of(faces, 'eye').flatMap(({ points }) => points.map(([x]) => x + at * CELL))
            );
            const ys = cells.flatMap(({ faces }) => of(faces, 'eye').flatMap(({ points }) => points.map(([, y]) => y)));
            const [wide, tall] = [xs, ys].map((all) => Math.max(...all) - Math.min(...all));
            return Math.min(wide!, tall!) < 1.6;
        });
        expect(slits.length / skeletons.length).toBeCloseTo(0.35, 0.9);
    });

    it("takes its fish's colours, ink or a hue, its eye standing out in its socket in each theme", () => {
        const paints = bonePaints({ tail: 63, body: 'ink', eye: 200 });
        expect([paints.tail.night.h, paints.tail.day.h, paints.eye.night.h]).toEqual([63, 63, 200]);
        expect(paints.body.night.c).toBeLessThan(0.05);
        expect(bonePaints({ tail: 'ink', body: 120, eye: 'ink' }).body.night.h).toBe(120);
        for (const theme of ['night', 'day'] as const)
            expect(Math.abs(paints.eye[theme].l - paints.socket[theme].l)).toBeGreaterThan(0.25);
        // Its bones too: light at Midnight, dark in Daylight
        expect(paints.body.night.l).toBeGreaterThan(0.8);
        expect(paints.body.day.l).toBeLessThan(0.5);
    });
});
