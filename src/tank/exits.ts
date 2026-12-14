// How a fish swapped out leaves the tank (docs/adr/0042-fish-come-and-go-their-ways.md): a way drawn at each swap, so
// no two are alike. It swims out past the wall nearer to it, as one comes in past a wall, backwards; it goes up into
// the glare of the surface or down to the floor as it fades, a dive or a rise backwards; or it fades where it swims.
// Pure: school.ts sets it off, sim.ts swims it. The fish coming in takes one of the first cast's ways (descent.ts).
import { drawWeighted, rangeDrawer } from './chance.ts';
import type { Random } from './chance.ts';
import type { Exit } from './sim.ts';

/** The ways out, each as likely as its weight; past a wall only for a fish out within `side` seconds at its pace, so a
 * slow far fish in the middle of a wide tank does not take a minute: it leaves another way. Seconds a way up or down
 * takes as it fades, and how far the nose points, in degrees. */
export const EXIT = {
    ways: [
        { way: 'side', weight: 0.5 },
        { way: 'up', weight: 0.2 },
        { way: 'down', weight: 0.2 },
        { way: 'fade', weight: 0.1 }
    ],
    side: 16,
    took: [1.6, 2.6],
    nose: [10, 24]
} as const;

/** A way out, drawn with `random`, for a fish `sideTime` seconds from out past the wall nearer to it (sim.ts), past it
 * by `beyond` pixels, where nothing of it shows. */
export function planExit(random: Random, sideTime: number, beyond: number): Exit {
    const ways = EXIT.ways.filter(({ way }) => way !== 'side' || sideTime <= EXIT.side);
    const { way } = drawWeighted(random, ways);
    if (way === 'side') return { way, beyond };
    if (way === 'fade') return { way };
    const draw = rangeDrawer(random);
    return { way, took: draw(EXIT.took), nose: draw(EXIT.nose) };
}
