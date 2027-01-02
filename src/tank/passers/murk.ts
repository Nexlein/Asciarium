// The water clouds where too many crumbs lie on the sand (docs/adr/0086-the-water-is-alive.md): now and then a puff
// rises off one of them, hangs there and thins out, drawn as an octopus's ink is, in a style of its own, paler and far
// slower. Once enough of them are eaten there, or fade, no more come and the water clears.
import { createClouds } from './draw/clouds.ts';
import { MURK } from './draw/ink.ts';
import { device } from '../screen/screen.ts';
import { tintsOf } from '../low-poly/tints.ts';
import { drawOne, within } from '../world/chance.ts';
import { smooth } from '../world/easing.ts';
import { MOTIF_STYLES, styleOf } from '../world/mix.ts';
import type { Mix } from '../world/mix.ts';
import type { Crumb, World } from '../world/sim.ts';

/** How many crumbs on the sand cloud the water, drawn anew for each puff; the seconds between two; how many times as
 * large as ink each is, and how far over its crumb, in pixels. */
const RISES = { from: [4, 8], wait: [0.5, 2.2], size: [0.8, 1.9], over: [4, 26] } as const;
/** How many puffs hang at once, at most. */
const MOST = { wide: 6, phone: 3 } as const;
/** How much of its time a puff takes to show, drawn for each visit. */
const GATHERS = [0.2, 0.45] as const;

export interface MurkView {
    /** Moves it on in this world, with the crumbs that lie on its sand now: once a frame. */
    frame(seconds: number, world: World, crumbs: readonly Crumb[]): void;
    clear(): void;
}

/** The murk in this plane, in the visit's mix of styles. */
export function createMurk(plane: HTMLElement, mix: Mix): MurkView {
    const random = Math.random;
    const gathers = within(random, GATHERS);
    const clouds = createClouds('murk', MURK, (gone) => smooth(gone / gathers) * (1 - gone));
    let from = within(random, RISES.from);
    let wait = 0;
    return {
        frame(seconds, world, crumbs) {
            clouds.frame(seconds, world);
            wait -= seconds;
            if (crumbs.length < from || wait > 0) return;
            wait = within(random, RISES.wait);
            from = within(random, RISES.from);
            if (clouds.count() >= MOST[device()]) return;
            const { x, y } = drawOne(random, crumbs)!;
            const look = { style: styleOf(mix, random, MOTIF_STYLES), size: within(random, RISES.size) };
            clouds.leave({ ...look, plane, paints: tintsOf(random), random }, x, y - within(random, RISES.over));
        },
        clear: () => clouds.clear()
    };
}
