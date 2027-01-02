// What a creature that passes by is made of, whatever it is drawn in: a few hulls, limbs, eyes and marks, in the order
// they are painted, as it holds itself at a moment of its stroke. Its low poly, pixel and character drawings are all
// made from these (facets.ts, pixels.ts, characters.ts), so it moves alike in each. A unit is a CSS pixel, its middle
// at 0, 0; it looks right, or at the viewer. Pure: no page.
import { placeAt } from '../low-poly/solids.ts';
import type { Point, Seen } from '../low-poly/solids.ts';
import type { Place } from '../world/geometry.ts';
import type { Tint } from '../low-poly/tints.ts';

/** A part of a creature, and what it is written in, in characters (characters.ts), nothing where only its drawings show
 * it. A hull is an outline, the first of its two characters along its top, the second along its foot, or one alone
 * (`face`), as large and as far turned, in radians, as told. A limb is a row of them, along it or `across` it; of two,
 * each stands where the line bends its way, or, on a wide one, on its side; the last may be another (`tip`). */
export type Part =
    /** Something round: its outline, and the points inside it that come out toward the viewer. */
    | {
          kind: 'hull';
          tint: Tint;
          outline: readonly Point[];
          domes: readonly Point[];
          text?: string;
          face?: string;
          size?: number;
          turn?: number;
      }
    /** An arm, a thread, a flipper: a line, half as wide at each of its points as told. */
    | {
          kind: 'limb';
          tint: Tint;
          line: readonly Place[];
          widths: readonly number[];
          text?: string;
          tip?: string;
          size?: number;
          across?: boolean;
      }
    /** An eye: dark with a glint, or pale with a dark heart. */
    | { kind: 'eye'; at: Place; size: number; look: 'dark' | 'pale'; text?: string }
    /** A spot, a knob. */
    | { kind: 'mark'; tint: Tint; at: Place; size: number; text?: string };

/** How a creature holds itself: how far it has drawn itself in, from 0 to 1; its arms, its threads or its flippers wide
 * open, up to 1, or held close, down to -1; its head, or what trails after it, swung one way, up to 1, or the other,
 * down to -1; and how far the whole of it is turned, in radians, clockwise. */
export interface Posture {
    tuck: number;
    spread: number;
    lean: number;
    tilt: number;
}

/** A moment of a creature's swim: how far into its stroke it is, and into the slower sway of what trails, each from 0
 * to 1 and round again; how it holds itself; and the way it looks, 1 as drawn, to its right, -1 to its left, seen more
 * end on between the two. */
export interface Moment extends Posture {
    stroke: number;
    sway: number;
    facing: number;
}

/** A creature: its parts at any moment, always the same ones in the same order. */
export type Creature = (moment: Moment) => readonly Part[];

/** The places these parts go through. */
export const placesOf = (parts: readonly Part[]): Seen[] =>
    parts.flatMap((part): readonly Seen[] => {
        if (part.kind === 'hull') return part.outline;
        return part.kind === 'limb' ? part.line : [part.at];
    });

/** Level, as it is drawn. */
export const LEVEL: Posture = { tuck: 0, spread: 0, lean: 0, tilt: 0 };

/** Midway through all a creature does: what is counted or cut once, for every moment, is at this one. */
export const MIDWAY: Moment = { stroke: 0.5, sway: 0, facing: 1, ...LEVEL };

/** A whole turn. */
export const TURN = 2 * Math.PI;

/** How hard a creature that swims by strokes pushes, this far into one: up to 1 at once, then slowly back to 0. */
export function pushAt(stroke: number, up = 0.24): number {
    return stroke < up ? Math.sin((stroke / up) * (Math.PI / 2)) : (1 - (stroke - up) / (1 - up)) ** 1.7;
}

/** A line of `count` even steps from a place, `long` in all, each at an angle of its own, by how far along it is, from
 * 0 to 1. */
export function chain(from: Place, long: number, count: number, angleAt: (far: number) => number): Place[] {
    const line: Place[] = [from];
    for (let at = 1; at <= count; at++) line.push(placeAt(line[at - 1]!, angleAt(at / count), long / count));
    return line;
}

/** Half widths along a line of `count` steps, from `root` down to `tip`. */
export const tapered = (count: number, root: number, tip: number, by = 1): number[] =>
    Array.from({ length: count + 1 }, (_, at) => root + (tip - root) * (at / count) ** by);

/** Whether a point is inside this outline: a line from it crosses the outline an odd number of times. */
export function isInside(outline: readonly Seen[], x: number, y: number): boolean {
    let inside = false;
    for (const [at, [ax, ay]] of outline.entries()) {
        const [bx, by] = outline.at(at - 1)!;
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
}
