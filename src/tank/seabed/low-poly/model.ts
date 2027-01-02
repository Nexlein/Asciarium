// A thing of the seabed in low poly (docs/adr/0076-low-poly-on-the-seabed.md): its poses as flat faces in space, in its
// tints (src/tank/low-poly/tints.ts), and the few pieces several of them share. Drawn round its own middle, on sand at
// 0, up under it; a unit is a CSS pixel. Pure: no page.
import { glint } from '../../low-poly/motifs.ts';
import { above, cap, facesOf, limb, moved, quad, ring } from '../../low-poly/solids.ts';
import type { Face, Limb, Point, Ring, Solid } from '../../low-poly/solids.ts';
import type { Place } from '../../world/geometry.ts';
import type { Random } from '../../world/chance.ts';
import type { Tint } from '../../low-poly/tints.ts';

export type Faces = Face<Tint>[];

/** A model: its poses, the same size, the first the one it stands in; the way it faces as drawn, `front` for one that
 * looks the same from either side; and, for a thing that lies still, how much of its foot the sand may cover. */
export interface Model {
    poses: readonly [Solid<Tint>, ...Solid<Tint>[]];
    facing: 'left' | 'right' | 'front';
    sinks?: number;
    /** The hue its own colour comes in: any, unless told. */
    hue?: number;
}

/** Room for the line that closes a face, round the whole. */
const MARGIN = 0.25;
/** How far over its lowest point a point of a thing's foot may be. */
const LEVEL = 0.5;

/** A thing that leans, this many radians to the right, in every pose: the lower end of its foot in the sand, cut flat
 * there, the other on it. */
function leaning([first, ...others]: readonly [Faces, ...Faces[]], lean: number): [Faces, ...Faces[]] {
    const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
    const down = (x: number, y: number) => x * sin + y * cos;
    const points = [first, ...others].flat().flatMap((face) => face.points);
    // Where the higher end of its foot comes
    const lowest = Math.max(...points.map(([, y]) => y));
    const sand = Math.min(...points.flatMap(([x, y]) => (y > lowest - LEVEL ? [down(x, y)] : [])));
    const tilted = (pose: Faces) =>
        above(
            moved(pose, ([x, y, z]) => [x * cos - y * sin, down(x, y), z]),
            sand
        );
    return [tilted(first), ...others.map(tilted)];
}

/** These poses, `size` times as large as drawn and leaning by `lean`, in the one box round all of them: the same size,
 * each in place over the others, on the sand, which may cover `sinks` of their height. */
export function framed(
    upright: readonly [Faces, ...Faces[]],
    facing: Model['facing'],
    { size = 1, sinks = 0, lean = 0 }: { size?: number; sinks?: number; lean?: number } = {}
): Model {
    const poses = lean ? leaning(upright, lean) : upright;
    const points = poses.flat().flatMap((face) => face.points);
    const [left, right] = [Math.min(...points.map(([x]) => x)), Math.max(...points.map(([x]) => x))];
    const [top, foot] = [Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([, y]) => y))];
    const [wide, high] = [size * (right - left) + 2 * MARGIN, size * (foot - top) + MARGIN];
    const solid = (pose: Faces): Solid<Tint> => ({
        wide,
        high,
        faces: moved(pose, ([x, y, z]) => [size * (x - left) + MARGIN, size * (y - top) + MARGIN, size * z])
    });
    const [first, ...others] = poses;
    return { poses: [solid(first), ...others.map(solid)], facing, sinks: sinks * high };
}

/** Limbs in this colour. */
export const limbsOf = (tint: Tint, limbs: readonly Limb[]): Faces =>
    facesOf(
        tint,
        limbs.flatMap(({ line, widths }) => limb(line, widths))
    );

/** These faces, drawn up from 0, 0, in a box whose foot has it in its middle, what the page turns or leans them
 * round; what would hang under it cut flat there. */
export function rooted(drawn: Faces): Solid<Tint> {
    const faces = above(drawn, 0);
    const points = faces.flatMap((face) => face.points);
    const reach = Math.max(...points.map(([x]) => Math.abs(x))) + MARGIN;
    const high = MARGIN - Math.min(...points.map(([, y]) => y));
    return { wide: 2 * reach, high, faces: moved(faces, ([x, y, z]) => [x + reach, high + y, z]) };
}

/** A pose of a model, turned to face the other way or not, without `sunk` of its foot: its box ends there. */
export function solidOf({ poses }: Model, index: number, turned: boolean, sunk: number): Solid<Tint> {
    const { wide, high, faces } = poses[index] ?? poses[0];
    return { wide, high: high - sunk, faces: turned ? moved(faces, ([x, y, z]) => [wide - x, y, z]) : faces };
}

/** A line as a thin flat strip: what parts two plates, a feeler. */
export const strip = (tint: Tint, line: readonly Place[], wide: number): Faces =>
    facesOf(
        tint,
        limb(
            line,
            line.map(() => wide / 2),
            0
        )
    );

/** Where the flats of something round meet, seen from the front: this share of half its width either side of its
 * middle, and this much of it out. */
export const FLAT = 0.44;
const FLAT_OUT = 0.65;

/** An edge round something round: its middle, half its width, and how far under that its near side is, as a share. */
type Edge = readonly [x: number, y: number, half: number, down?: number];

/** A stretch of something round, from one edge to the other: the three flats seen from the front. */
export function column(foot: Edge, top: Edge): Point[][] {
    const [from, to] = [foot, top].map(([x, y, half, down = 0]) =>
        [
            [-1, 0, 0],
            [-FLAT, down, FLAT_OUT],
            [FLAT, down, FLAT_OUT],
            [1, 0, 0]
        ].map(([across, under, out]): Point => [x + across! * half, y + under! * half, out! * half])
    );
    return from!.slice(1).flatMap((end, at) => quad(from![at]!, to![at]!, to![at + 1]!, end));
}

/** A stone cut round this middle, `across` from it to its edge and `down` as much unless told, its top `out` toward the
 * viewer, up and to the left: a knob, a pearl, a jewel. */
export function stone(random: Random, [x, y]: Place, { out, ...cut }: Ring & { out: number }): Point[][] {
    return cap(ring(random, [x, y, 0], cut), [x - cut.across * 0.17, y - cut.across * 0.24, out]);
}

/** An eye: dark with a glint, or pale with a dark heart, turned a little `aside`. */
export function eye(random: Random, [x, y]: Place, size: number, kind: 'dark' | 'pale'): Faces {
    const round = (across: number, sides: number, aside = 0) =>
        ring(random, [x + aside, y, 0], { across, sides, turn: random() * Math.PI });
    if (kind === 'pale')
        return [...facesOf('white', [round(size, 6)]), ...facesOf('dark', [round(size / 2, 5, size / 5)])];
    return [...facesOf('dark', [round(size, 6)]), ...facesOf('white', [glint(random, [x, y], size)])];
}
