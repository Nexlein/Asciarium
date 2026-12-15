// The visitor's fish, let go from the maker (docs/adr/0035-three-ways-into-the-water.md): one of three ways into the
// water, drawn at each let-go, and how it goes, drawn too, so no two launches are alike. The pane fades with the fish
// still in it, and the fish comes in past a wall; or the fish swims off from the preview, slowly, shrinking to its
// size, and the pane fades behind it; or the pane fades, and the fish dives in from the surface. Pure: arrivals.ts
// draws the way and sets it off, maker.ts swims the preview, sim.ts the fish.
import { drawCount, drawOne, within } from './chance.ts';
import type { Random } from './chance.ts';

/** The launch's times, in seconds, and the ranges each way is drawn from. The pane fades; the preview, swum onto the
 * fish, fades out over it as the fish swims on, and the name under the fish fades in. Heights are shares of the open
 * water under the words, kept off its edges. */
export const LAUNCH = {
    fade: 0.45,
    coast: 0.2,
    name: 0.6,
    height: [0.12, 0.88],
    /** Seconds of its cruise from where the tank's edge hides it. */
    in: { after: [0.3, 1.5] },
    /** Seconds the swim takes; how far it sinks on the way, in its line's heights (below 0, it rises); when the pane
     * starts to fade, as a share of the swim. */
    swim: { took: [2.2, 3.2], drift: [-0.4, 1.6], wait: [0.25, 0.5] },
    /** Where it dives in, across the tank from the wall behind it, as a share of the room; seconds the dive takes;
     * how far its nose points down as it goes in, in degrees; how many bubbles rise behind it. */
    dive: { across: [0.08, 0.6], took: [1.3, 2.1], nose: [22, 40], bubbles: [3, 6] }
} as const;

/** How one fish goes into the water: the way drawn, and what it goes by. */
export type LaunchPlan =
    | { way: 'in'; side: 'left' | 'right'; height: number; after: number }
    | { way: 'swim'; took: number; drift: number; wait: number }
    | {
          way: 'dive';
          facing: 'right' | 'left';
          across: number;
          height: number;
          took: number;
          nose: number;
          bubbles: number;
      };

const WAYS = ['in', 'swim', 'dive'] as const;
/** The walls a fish may come in past. */
export const SIDES = ['left', 'right'] as const;
const FACINGS = ['right', 'left'] as const;

/** A way into the water, each as likely, and how it goes: drawn with `random`. */
export function planLaunch(random: Random): LaunchPlan {
    const way = drawOne(random, WAYS);
    if (way === 'in')
        return {
            way,
            side: drawOne(random, SIDES),
            height: within(random, LAUNCH.height),
            after: within(random, LAUNCH.in.after)
        };
    if (way === 'swim') {
        const { took, drift, wait } = LAUNCH.swim;
        return { way, took: within(random, took), drift: within(random, drift), wait: within(random, wait) };
    }
    const { across, took, nose, bubbles } = LAUNCH.dive;
    return {
        way,
        facing: drawOne(random, FACINGS),
        across: within(random, across),
        height: within(random, LAUNCH.height),
        took: within(random, took),
        nose: within(random, nose),
        bubbles: drawCount(random, bubbles)
    };
}

/** From rest, and settling in: slow at both ends. */
function calm(progress: number): number {
    return progress * progress * (3 - 2 * progress);
}

/** A progress, held between its ends. */
function held(progress: number): number {
    return Math.min(1, Math.max(0, progress));
}

/** The preview's swim off, in pixels and seconds: from where it was, its nose goes `along` its way and `drop` down,
 * and the fish shrinks to `scale` of the preview's size, in `took` seconds; it tilts as its plane's fish do (`tilt`,
 * personality.ts), from how fast it sinks or rises. */
export interface Flight {
    along: number;
    drop: number;
    scale: number;
    took: number;
    tilt: { gain: number; most: number };
}

/** Where the preview is, `progress` (0 to 1) into its swim off, from where it was, its nose the origin: it sets off
 * from rest and speeds up evenly, so it swims on as the fish at the end (`endSpeed`); it sinks or rises from rest and
 * settles at its height; it shrinks most at first, as a fish swimming away into the water. Its pitch is in degrees,
 * nose up above 0, as the world's (sim.ts). */
export function swimPath(flight: Flight, progress: number): { x: number; y: number; scale: number; pitch: number } {
    const at = held(progress);
    const sinking = (flight.drop * 6 * at * (1 - at)) / flight.took;
    const { gain, most } = flight.tilt;
    return {
        x: flight.along * at * at,
        y: flight.drop * calm(at),
        scale: 1 + (flight.scale - 1) * (1 - (1 - at) ** 2),
        pitch: Math.min(most, Math.max(-most, -sinking * gain))
    };
}

/** How fast the preview swims at the end of its swim off, in pixels a second: as the fish it becomes sets off. */
export function endSpeed(flight: Flight): number {
    return (2 * flight.along) / flight.took;
}

/** Samples per second of a swim off: its keyframes. */
const FRAMES_PER_SECOND = 30;

/** Its turn, from a pitch: a fish facing right noses up turning back (as render.ts places a fish). */
function turnOf(pitch: number, facing: 'right' | 'left'): number {
    return facing === 'right' ? -pitch : pitch;
}

/** A transform, its parts in this order: moved, turned about its nose, scaled. */
function transformOf(x: number, y: number, degrees: number, scale: number): string {
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${degrees.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
}

/** A keyframe of the preview's swim off, as the page animates it: a type of its own, as this file runs in Node too. */
type SwimFrame = { transform: string; opacity?: number };

/** The preview's swim off as keyframes, the way it faces; then its coast as it fades out over the fish, as fast as it
 * swam at the end, for LAUNCH.coast seconds. Both for a preview whose transform origin is its nose. */
export function swimFrames(flight: Flight, facing: 'right' | 'left'): { swim: SwimFrame[]; coast: SwimFrame[] } {
    const way = facing === 'right' ? 1 : -1;
    const count = Math.max(Math.round(flight.took * FRAMES_PER_SECOND), 1);
    const swim = Array.from({ length: count + 1 }, (_, frame) => {
        const { x, y, scale, pitch } = swimPath(flight, frame / count);
        return { transform: transformOf(way * x, y, turnOf(pitch, facing), scale) };
    });
    const end = (x: number) => transformOf(way * x, flight.drop, 0, flight.scale);
    const coast = [
        { transform: end(flight.along), opacity: 1 },
        { transform: end(flight.along + endSpeed(flight) * LAUNCH.coast), opacity: 0 }
    ];
    return { swim, coast };
}

/** How a dive goes, `progress` (0 to 1) into it: how much of its drop is left, falling fast as it goes in and levelling
 * out, and how far its nose is down, as steep as its fall. Both from 1 to 0. */
export function diveAt(progress: number): { drop: number; nose: number } {
    const left = 1 - held(progress);
    return { drop: left ** 2, nose: left };
}
