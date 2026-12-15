// How a fish swapped out leaves the tank (docs/adr/0042-fish-come-and-go-their-ways.md): a way drawn at each swap, so
// no two are alike. It swims out past the wall nearer to it, as one comes in past a wall, backwards; it goes up into
// the glare of the surface or down to the floor as it fades, a dive or a rise backwards; or it fades where it swims.
// Pure: school.ts sets it off, sim/leaving.ts swims it. The fish coming in takes one of the first cast's ways
// (descent.ts).
import { drawWeighted, rangeDrawer } from './chance.ts';
import type { Random } from './chance.ts';
import { ENTRY } from './descent.ts';
import type { Exit } from './sim.ts';

/** How a fish swapped out leaves. */
export const EXIT = {
    /** The ways out, each as likely as its weight. */
    ways: [
        { way: 'side', weight: 0.5 },
        { way: 'up', weight: 0.2 },
        { way: 'down', weight: 0.2 },
        { way: 'fade', weight: 0.1 }
    ],
    /** Past a wall only for a fish out within this many seconds at its pace: a slow far fish in the middle of a wide
     * tank would take a minute, so it leaves another way. */
    side: 16,
    /** Seconds a way up or down takes as it fades, and how far the nose points, in degrees: a rise from the floor's. */
    took: ENTRY.rise.took,
    nose: ENTRY.rise.nose
} as const;

/** A way out, drawn with `random`, for a fish `sideTime` seconds from out past the wall nearer to it (sim/leaving.ts),
 * past it by `beyond` pixels, where nothing of it shows. */
export function planExit(random: Random, sideTime: number, beyond: number): Exit {
    const ways = EXIT.ways.filter(({ way }) => way !== 'side' || sideTime <= EXIT.side);
    const { way } = drawWeighted(random, ways);
    if (way === 'side') return { way, beyond };
    if (way === 'fade') return { way };
    const draw = rangeDrawer(random);
    return { way, took: draw(EXIT.took), nose: draw(EXIT.nose) };
}
