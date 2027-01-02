// Rings on the water, where the pointer passed or tapped, or a fish broke the surface: the light field draws them.
import { within } from '../chance.ts';
import type { World } from './types.ts';

/** Ripples at once, at most. */
const MAX_RIPPLES = 8;
/** What each ring is drawn from: how many pixels a second it spreads, how bright its edge starts, from 0 to 1, and how
 * many seconds it lasts. */
const RING = { speed: [140, 230], light: [0.7, 1], life: [2.8, 4.2] } as const;

/** A ring on the water, where the pointer passed: light only. */
export function ripple(world: World, x: number, y: number): void {
    const { ringRandom: random, t: t0 } = world;
    const [speed, light, life] = [within(random, RING.speed), within(random, RING.light), within(random, RING.life)];
    world.ripples.push({ x, y, t0, speed, light, life });
    if (world.ripples.length > MAX_RIPPLES) world.ripples.shift();
}

/** Lets the rings that lasted their time go. */
export function fadeRipples(world: World): void {
    world.ripples = world.ripples.filter((ring) => world.t - ring.t0 < ring.life);
}
