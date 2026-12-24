// A thing of the seabed in low poly (docs/adr/0076-low-poly-on-the-seabed.md): its poses as flat faces in space, in its
// tints (tints.ts), and the few pieces several of them share. Drawn round its own middle, on sand at 0, up under it; a
// unit is a CSS pixel. Pure: no page.
import { facesOf, limb, ring } from '../../low-poly/solids.ts';
import type { Face, Point, Solid } from '../../low-poly/solids.ts';
import type { Random } from '../../world/chance.ts';
import type { Tint } from './tints.ts';

export type Faces = Face<Tint>[];

/** A model: its poses, the same size, the first the one it stands in; the way it faces as drawn, `front` for one that
 * looks the same from either side; and, for a thing that lies still, how much of its foot the sand may cover. */
export interface Model {
    poses: readonly [Solid<Tint>, ...Solid<Tint>[]];
    faces: 'left' | 'right' | 'front';
    sinks?: number;
    /** The hue its own colour comes in: any, unless told. */
    hue?: number;
}

/** Room for the line that closes a face, round the whole. */
const MARGIN = 0.25;

/** These poses, `size` times as large as drawn, in the one box round all of them: the same size, each in place over the
 * others, on the sand, which may cover `sinks` of their height. */
export function framed(
    poses: readonly [Faces, ...Faces[]],
    faces: Model['faces'],
    { size = 1, sinks = 0 }: { size?: number; sinks?: number } = {}
): Model {
    const points = poses.flat().flatMap((face) => face.points);
    const [left, right] = [Math.min(...points.map(([x]) => x)), Math.max(...points.map(([x]) => x))];
    const [top, foot] = [Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([, y]) => y))];
    const [wide, high] = [size * (right - left) + 2 * MARGIN, size * (foot - top) + MARGIN];
    const solid = (pose: Faces): Solid<Tint> => ({
        wide,
        high,
        faces: pose.map((face) => ({
            ...face,
            points: face.points.map(([x, y, z]): Point => [
                size * (x - left) + MARGIN,
                size * (y - top) + MARGIN,
                size * z
            ])
        }))
    });
    const [first, ...others] = poses;
    return { poses: [solid(first), ...others.map(solid)], faces, sinks: sinks * high };
}

/** A pose of a model, turned to face the other way or not, without `sunk` of its foot: its box ends there. */
export function solidOf({ poses }: Model, index: number, turned: boolean, sunk: number): Solid<Tint> {
    const { wide, high, faces } = poses[index] ?? poses[0];
    const mirrored = ([x, y, z]: Point): Point => [wide - x, y, z];
    return {
        wide,
        high: high - sunk,
        faces: turned ? faces.map((face) => ({ ...face, points: face.points.map(mirrored) })) : faces
    };
}

/** A line as a thin flat strip: what parts two plates, a feeler. */
export const strip = (tint: Tint, line: readonly (readonly [number, number])[], wide: number): Faces =>
    facesOf(
        tint,
        limb(
            line,
            line.map(() => wide / 2),
            0
        )
    );

/** An eye: dark with a glint, or pale with a dark heart, turned a little `aside`. */
export function eye(random: Random, [x, y]: readonly [number, number], size: number, kind: 'dark' | 'pale'): Faces {
    const round = (across: number, sides: number, aside = 0) =>
        ring(random, [x + aside, y, 0], { across, sides, turn: random() * Math.PI });
    if (kind === 'pale')
        return [...facesOf('white', [round(size, 6)]), ...facesOf('dark', [round(size / 2, 5, size / 5)])];
    const glint: Point[] = [
        [x - size * 0.6, y - size * 0.1, 0],
        [x - size * 0.05, y - size * 0.7, 0],
        [x + size * 0.15, y - size * 0.05, 0]
    ];
    return [...facesOf('dark', [round(size, 6)]), ...facesOf('white', [glint])];
}
