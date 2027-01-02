// Low poly (docs/adr/0075-low-poly.md): a thing as flat faces in space, few and large, and the few solids things are
// made of, a limb, a cap, a mesh. A face's points say how far it leans, which is all its light needs
// (src/tank/low-poly/light.ts); facets.ts makes flat shapes of it. Pure: no page.
import { within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Place } from '../world/sky/stars.ts';

/** A point: across, down, and toward the viewer. */
export type Point = readonly [x: number, y: number, z: number];

/** A flat face, its points in order round it, never hollow, in a colour its thing names; `jaw`, a piece of the jaw of
 * the owner's fish, which opens as it eats. */
export interface Face<Colour extends string = string> {
    points: readonly Point[];
    colour: Colour;
    jaw?: boolean;
}

/** A thing: its size, and its faces in the order they are painted. */
export interface Solid<Colour extends string = string> {
    wide: number;
    high: number;
    faces: readonly Face<Colour>[];
}

/** Under this area, a face is a line: left out. */
const LEAST = 0.01;

/** Twice the area these points go round, seen from the front: above 0 clockwise. */
function turning(points: readonly Point[]): number {
    return points.reduce((sum, [x, y], at) => {
        const [nextX, nextY] = points[(at + 1) % points.length]!;
        return sum + x * nextY - nextX * y;
    }, 0);
}

/** How much of the drawing these points cover. */
export const areaOf = (points: readonly Point[]): number => Math.abs(turning(points)) / 2;

/** The same points, clockwise seen from the front. */
export const clockwise = (points: readonly Point[]): readonly Point[] =>
    turning(points) < 0 ? points.toReversed() : points;

/** These flat shapes as faces of this colour, without those seen edge on. */
export const facesOf = <Colour extends string>(colour: Colour, shapes: readonly (readonly Point[])[]): Face<Colour>[] =>
    shapes.filter((points) => areaOf(points) > LEAST).map((points) => ({ points, colour }));

/** A point up to `by` off this one across, down and out, either way. */
export const near = (random: Random, [x, y, z]: Point, by: number): Point => [
    x + (2 * random() - 1) * by,
    y + (2 * random() - 1) * by,
    z + (2 * random() - 1) * by
];

/** A place on the drawing: across, and down. */
export type { Place };
/** A place, or a point as seen from the front. */
export type Seen = readonly [x: number, y: number, ...out: unknown[]];

/** How far some places reach: the left, the top, the right and the foot of the box round them. */
export type Bounds = readonly [left: number, top: number, right: number, foot: number];

export function boundsOf(places: readonly Seen[]): Bounds {
    let [left, top, right, foot] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of places) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > foot) foot = y;
    }
    return [left, top, right, foot];
}

/** The way across a line at one of its points, one long, from the points either side of it: over a line that goes
 * left, under one that goes right. */
export function acrossAt(line: readonly Place[], at: number): Place {
    const [fromX, fromY] = line[Math.max(0, at - 1)]!;
    const [toX, toY] = line[Math.min(line.length - 1, at + 1)]!;
    const long = Math.hypot(toX - fromX, toY - fromY) || 1;
    return [-(toY - fromY) / long, (toX - fromX) / long];
}

/** The place `far` from another, at this angle, in radians round from pointing right. */
export const placeAt = ([x, y]: Place, angle: number, far: number): Place => [
    x + Math.cos(angle) * far,
    y + Math.sin(angle) * far
];

/** The place `far` up from another, leaning this many radians to the right of upright. */
export const upFrom = (from: Place, lean: number, far: number): Place => placeAt(from, lean - Math.PI / 2, far);

/** The point `far` from a place, at this angle, `out` toward the viewer. */
export const roundAt = (from: Place, angle: number, far: number, out = 0): Point => [...placeAt(from, angle, far), out];

/** Faces, each of their points moved. */
export const moved = <Colour extends string>(
    faces: readonly Face<Colour>[],
    to: (point: Point) => Point
): Face<Colour>[] => faces.map((face) => ({ ...face, points: face.points.map(to) }));

/** Four points in order round them, which need not lie flat: two triangles. */
export const quad = (a: Point, b: Point, c: Point, d: Point): Point[][] => [
    [a, b, c],
    [a, c, d]
];

/** A round: how far from its middle to its edge across, and down unless as far; its corners, the first at `turn`, each
 * off it by up to `stray` of its radius. */
export interface Ring {
    across: number;
    down?: number;
    sides: number;
    turn?: number;
    stray?: number;
}

/** Points round a middle, `sides` of them, from `turn` radians on, each off the round by up to `stray` of its radius
 * either way. */
export function ring(
    random: Random,
    [x, y, z]: Point,
    { across, down = across, sides, turn = 0, stray = 0 }: Ring
): Point[] {
    return Array.from({ length: sides }, (_, at) => {
        const angle = turn + (at * 2 * Math.PI) / sides;
        const far = within(random, [1 - stray, 1 + stray]);
        return [x + Math.cos(angle) * across * far, y + Math.sin(angle) * down * far, z];
    });
}

/** A triangle from each side of a ring to one point over it: a cut stone, a cone seen from its tip. */
export const cap = (round: readonly Point[], top: Point): Point[][] =>
    round.map((from, at) => [from, round[(at + 1) % round.length]!, top]);

/** How deep two shapes may lie one over the other and still be side by side: what rounding takes. */
const TOUCH = 0.02;

/** Whether what reaches so far and what reaches so far stand side by side. */
export const areApart = (a: Bounds, b: Bounds) =>
    a[2] < b[0] + TOUCH || b[2] < a[0] + TOUCH || a[3] < b[1] + TOUCH || b[3] < a[1] + TOUCH;

/** Whether two shapes stand side by side along this way across the drawing, one long: from where to where each
 * reaches. */
function isParted(a: readonly Point[], b: readonly Point[], alongX: number, alongY: number): boolean {
    let [aFrom, aTo, bFrom, bTo] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of a) {
        const at = x * alongX + y * alongY;
        aFrom = Math.min(aFrom, at);
        aTo = Math.max(aTo, at);
    }
    for (const [x, y] of b) {
        const at = x * alongX + y * alongY;
        bFrom = Math.min(bFrom, at);
        bTo = Math.max(bTo, at);
    }
    return aTo < bFrom + TOUCH || bTo < aFrom + TOUCH;
}

/** Whether two shapes, neither hollow, lie one over the other: along no side of either do they part. How far
 * they reach tells most apart, and sooner (areApart). */
export function overlap(a: readonly Point[], b: readonly Point[]): boolean {
    for (const shape of [a, b])
        for (const [at, [x, y]] of shape.entries()) {
            const [nextX, nextY] = shape[(at + 1) % shape.length]!;
            const long = Math.hypot(nextX - x, nextY - y);
            if (long > 0 && isParted(a, b, (y - nextY) / long, (nextX - x) / long)) return false;
        }
    return true;
}

type Triangle = readonly [Point, Point, Point];

/** What rounding may put a point off a side it is on by, as the size of the triangle they make. */
const HAIR = 1e-9;

/** Whether a point lies in a triangle whose points go round clockwise, its sides included, or off one by `hair`. */
const isIn = (point: Point, [a, b, c]: Triangle, hair = 0): boolean =>
    [turning([a, b, point]), turning([b, c, point]), turning([c, a, point])].every((way) => way >= -hair);

/** Whether a point lies in the circle through a triangle's, which go round clockwise: by more than rounding, which
 * grows with their size, or two triangles on one circle would be turned for ever. */
function isWithin([x, y]: Point, [a, b, c]: Triangle): boolean {
    const [p, q, r] = [a, b, c].map(([px, py]) => ({ x: px - x, y: py - y, far: (px - x) ** 2 + (py - y) ** 2 }));
    return (
        p!.far * (q!.x * r!.y - r!.x * q!.y) -
            q!.far * (p!.x * r!.y - r!.x * p!.y) +
            r!.far * (p!.x * q!.y - q!.x * p!.y) >
        1e-12 * (p!.far + q!.far + r!.far) ** 2
    );
}

/** An outline cut in triangles between its corners, hollow or not: an ear at a time, a corner that sticks out over no
 * other point. */
function ears(outline: readonly Point[]): Triangle[] {
    const left = [...clockwise(outline)];
    const cut: Triangle[] = [];
    const earAt = (at: number): Triangle => [left.at(at - 1)!, left[at]!, left[(at + 1) % left.length]!];
    while (left.length > 2) {
        const at = left.findIndex((_, corner) => {
            const ear = earAt(corner);
            return turning(ear) >= 0 && !left.some((point) => !ear.includes(point) && isIn(point, ear));
        });
        // Every outline that does not cross itself has one
        cut.push(earAt(Math.max(0, at)));
        left.splice(Math.max(0, at), 1);
    }
    return cut;
}

/** The two triangles either side of a side they share, cut the other way across, if one's circle holds the other's
 * point. None where they make a hollow shape, nor along the outline, which one alone holds. */
function turned(one: Triangle, other: Triangle): [Triangle, Triangle] | undefined {
    for (const at of [0, 1, 2]) {
        const [a, b, c] = [one[at]!, one[(at + 1) % 3]!, one[(at + 2) % 3]!];
        const back = other.indexOf(b);
        if (back < 0 || other[(back + 1) % 3] !== a) continue;
        const d = other[(back + 2) % 3]!;
        const cut: [Triangle, Triangle] = [
            [a, d, c],
            [d, b, c]
        ];
        if (cut.some((shape) => turning(shape) < 2 * LEAST)) return undefined;
        return isWithin(d, [a, b, c]) ? cut : undefined;
    }
    return undefined;
}

/** An outline cut in triangles between its corners and the points inside it, as far from long and thin as they can be
 * (Delaunay's, held to the outline): they cover it all, once, whatever its hollows. A point outside it is left out. */
export function mesh(outline: readonly Point[], inside: readonly Point[]): Triangle[] {
    // Each point cuts the triangle it is in, or both it is on the side of
    const cut = inside.reduce(
        (shapes, point) =>
            shapes.flatMap((shape) => {
                if (!isIn(point, shape, HAIR)) return [shape];
                const [a, b, c] = shape;
                const pieces: Triangle[] = [
                    [a, b, point],
                    [b, c, point],
                    [c, a, point]
                ];
                return pieces.filter((piece) => turning(piece) > HAIR);
            }),
        ears(outline)
    );
    // Turned two by two till none is better the other way
    for (let one = 0; one < cut.length; one++)
        for (let other = 0; other < one; other++) {
            const better = turned(cut[one]!, cut[other]!);
            if (!better) continue;
            [cut[one], cut[other]] = better;
            one = -1;
            break;
        }
    return cut;
}

/** Quads between each two cuts beside each other, from point to point down them. */
export function slats(cuts: readonly (readonly Point[])[]): Point[][] {
    return cuts
        .slice(1)
        .flatMap((cut, at) =>
            cut.slice(1).flatMap((foot, row) => quad(cuts[at]![row]!, cut[row]!, foot, cuts[at]![row + 1]!))
        );
}

/** A stem, a leaf, an arm: a line, and half its width at each of its points. */
export interface Limb {
    line: readonly Place[];
    widths: readonly number[];
}

/** A limb along a line, half as wide at each of its points as told, a ridge down its middle that comes out `rise` times
 * as far: a stretch from one point to the next is two triangles either side. */
export function limb(line: readonly Place[], widths: readonly number[], rise = 0.9): Point[][] {
    const cuts = line.map(([x, y], at): Point[] => {
        const wide = widths[at]!;
        const [acrossX, acrossY] = acrossAt(line, at).map((way) => way * wide) as [number, number];
        return [
            [x + acrossX, y + acrossY, 0],
            [x, y, wide * rise],
            [x - acrossX, y - acrossY, 0]
        ];
    });
    return slats(cuts);
}

/** Across, or down: where in a point each is. */
const [ACROSS, DOWN] = [0, 1] as const;

/** These points without what lies past `at` across or down: before it where `keep` is 1, after it where it is -1. */
function clipped(points: readonly Point[], way: typeof ACROSS | typeof DOWN, at: number, keep: 1 | -1): Point[] {
    return points.flatMap((to, index) => {
        const from = points.at(index - 1)!;
        const [before, after] = [(from[way] - at) * keep, (to[way] - at) * keep];
        const kept = after >= 0 ? [to] : [];
        if (before >= 0 === after >= 0) return kept;
        const share = before / (before - after);
        const between = (axis: 0 | 1 | 2) => (axis === way ? at : from[axis] + (to[axis] - from[axis]) * share);
        return [[between(0), between(1), between(2)], ...kept];
    });
}

/** These faces, their points cut, without those of which nothing is left to see. */
const cutTo = <Colour extends string>(
    faces: readonly Face<Colour>[],
    cut: (points: readonly Point[]) => Point[]
): Face<Colour>[] =>
    faces.map((face) => ({ ...face, points: cut(face.points) })).filter(({ points }) => areaOf(points) > LEAST);

/** What stands over a line across a drawing, cut flat along it. */
export const above = <Colour extends string>(faces: readonly Face<Colour>[], line: number): Face<Colour>[] =>
    cutTo(faces, (points) => clipped(points, DOWN, line, -1));

/** What stands between two columns of a drawing, cut at each, as a drawing of its own from the first. */
export const slice = <Colour extends string>(
    faces: readonly Face<Colour>[],
    from: number,
    to: number
): Face<Colour>[] =>
    cutTo(faces, (points) =>
        clipped(clipped(points, ACROSS, from, 1), ACROSS, to, -1).map(([x, y, z]): Point => [x - from, y, z])
    );
