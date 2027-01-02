// The tank's room (docs/adr/0018-tank-engine.md): where the fish swim and where bubbles pop, and the page's measures
// that the world, the drawing and the light share: how far a plane overhangs the tank, and the surface's height.
// Pure: no page, as the world's Node tests import it; what reads the page as the tank is laid out is measure.ts.
import type { Tank } from '../world/sim.ts';

/** How far a plane overhangs the tank on each side (.plane in src/styles/tank/water.css): world points sit this
 * far in. */
export const OVERHANG = 24;

/** The surface's height, in pixels from the tank's top (.tank-surface in src/styles/tank/water.css): bubbles pop under
 * it, and the light keeps off it. */
export const SURFACE = 26;

/** How far the fish keep from the tank's sides, in pixels. */
const SIDE_MARGIN = 16;
/** How far past a wall a fish swims before nothing of it shows: the margin, and its glow (`glowLike` in
 * draw/fish/line-element.ts). */
export const OUT_BEYOND = SIDE_MARGIN + OVERHANG;
/** How far the fish keep above the tank's floor, in pixels: `most`, or a `share` of its height in a short tank; closer
 * under a phone's words, which take the water above. */
const FLOOR_BAND = { most: 190, share: 0.3 } as const;
const PHONE_FLOOR_BAND = { most: 140, share: 0.2 } as const;
/** How far the fish keep below the tank's top, in pixels: `most`, or a `share` of its height in a short tank;
 * further down under a taller bar. */
const SURFACE_BAND = { most: 130, share: 0.25 } as const;
/** How far under a phone's words the fish start, where the calm water round the words has thinned (.intro::before),
 * and the least water they keep to swim in whatever the words take, in pixels. */
const UNDER_WORDS = 34;
const LEAST_WATER = 160;

/** Where the fish swim and where bubbles pop, in a tank this big: below the surface and the bar, above the floor. A
 * short tank (a phone on its side) keeps them in less room, so they still have some to swim in; a bar that larger
 * text makes taller, or puts on two rows, pushes them down. `foot` is where the words end if they take the whole
 * width, on a phone: the fish swim under them, not hidden behind them. */
export function bounds(width: number, height: number, bar?: Tank['bar'], foot?: number): Tank {
    const band = foot === undefined ? FLOOR_BAND : PHONE_FLOOR_BAND;
    const bottom = height - Math.min(band.most, height * band.share);
    const under = foot === undefined ? 0 : Math.min(foot + UNDER_WORDS, bottom - LEAST_WATER);
    const surface = Math.min(SURFACE_BAND.most, height * SURFACE_BAND.share);
    return {
        left: SIDE_MARGIN,
        right: width - SIDE_MARGIN,
        // Never below the floor's line: a short tank under a tall bar leaves the fish one lane
        top: Math.min(Math.max(surface, bar?.bottom ?? 0, under), bottom),
        bottom,
        surface: SURFACE,
        bar
    };
}
