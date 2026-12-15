// Rings on the water, where the pointer passed or tapped, or a fish broke the surface: the light field draws them.
import type { World } from './types.ts';

/** Ripples at once, at most, and how long each lasts, in seconds. */
const MAX_RIPPLES = 8;
export const RIPPLE_LIFE = 3.5;

/** A ring on the water, where the pointer passed: light only. */
export function ripple(world: World, x: number, y: number): void {
    world.ripples.push({ x, y, t0: world.t });
    if (world.ripples.length > MAX_RIPPLES) world.ripples.shift();
}

/** Lets the rings older than RIPPLE_LIFE go. */
export function fadeRipples(world: World): void {
    world.ripples = world.ripples.filter((ring) => world.t - ring.t0 < RIPPLE_LIFE);
}
