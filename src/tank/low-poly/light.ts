// The light low poly things stand in (docs/adr/0075-low-poly.md): one for the whole tank, drawn once a visit. It falls
// from above, a little from one side, more or less clear cut and warm. How squarely it falls on a face gives the face
// its tone (src/tank/low-poly/tones.ts). Pure but for the visit's own light, drawn as the first thing is drawn in it.
import { drawSeed, seeded, within } from '../world/chance.ts';
import type { Point } from './solids.ts';
import { STEPS } from './tones.ts';
import type { Step } from './tones.ts';
import { clamp } from '../world/geometry.ts';

export interface Light {
    /** Where it comes from: a step long. */
    from: Point;
    /** How much its lit faces stand off those in shade: soft as on paper, or clear as on crystal. */
    clear: number;
    /** How far it turns what it falls on toward yellow, from 0 to 1. */
    warm: number;
}

/** What a visit draws its light from: its angle off straight above, in radians either side; how clear; how warm. */
const DRAWN = { angle: [-0.5, 0.5], clear: [0.75, 1.15], warm: [0.6, 1] } as const;
/** How far down and how far toward the viewer it falls, for one across at a right angle. */
const FALLS = { down: 0.86, front: 0.62 } as const;
/** From how squarely light falls on a face, 0 along it and 1 straight on it, to its step: how many steps a whole turn
 * takes, and how many of them the middle is under the colour as it is. */
const SPREAD = { over: 6.4, under: 0.7 } as const;

/** Sets the light's sequence apart from any other drawn from the same seed. */
const SALT = 0x6c1d_e53b;

/** These points as an arrow, one long. */
function unit([x, y, z]: Point): Point {
    const long = Math.hypot(x, y, z) || 1;
    return [x / long, y / long, z / long];
}

/** A light from its seed: the same seed, the same light. */
export function lightOf(seed: number): Light {
    const random = seeded(seed ^ SALT);
    const angle = within(random, DRAWN.angle);
    return {
        from: unit([Math.sin(angle), -Math.cos(angle) * FALLS.down, FALLS.front]),
        clear: within(random, DRAWN.clear),
        warm: within(random, DRAWN.warm)
    };
}

/** The light a drawing shown mirrored must be drawn in, for it to stand in this one. */
const mirrored = ({ from: [x, y, z], ...light }: Light): Light => ({ ...light, from: [-x, y, z] });

/** Which way a face looks: an arrow one long, out of it toward the viewer. */
function facing(points: readonly Point[]): Point {
    let [x, y, z] = [0, 0, 0];
    points.forEach(([ax, ay, az], at) => {
        const [bx, by, bz] = points[(at + 1) % points.length]!;
        x += (ay - by) * (az + bz);
        y += (az - bz) * (ax + bx);
        z += (ax - bx) * (ay + by);
    });
    return unit(z < 0 ? [-x, -y, -z] : [x, y, z]);
}

/** The tone of what looks this way, an arrow one long, in this light, from 0 in the deepest shade; a `calm` thing's,
 * under 1, keep nearer one another. */
export function stepAt([x, y, z]: Point, { from, clear }: Light, calm = 1): Step {
    const square = x * from[0] + y * from[1] + z * from[2];
    const step = Math.round((0.5 + (square - 0.5) * clear * calm) * SPREAD.over - SPREAD.under);
    return clamp(step, 0, STEPS.length - 1) as Step;
}

/** A face's tone in this light. */
export const stepOf = (points: readonly Point[], light: Light, calm = 1): Step => stepAt(facing(points), light, calm);

let visit: Light | undefined;

/** The visit's light, for a drawing shown as drawn, or mirrored. */
export function visitLight(isMirrored = false): Light {
    visit ??= lightOf(drawSeed(Math.random));
    return isMirrored ? mirrored(visit) : visit;
}
