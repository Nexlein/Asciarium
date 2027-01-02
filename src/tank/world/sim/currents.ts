// The currents (docs/adr/0086-the-water-is-alive.md): now and then the water sweeps through the tank one way. Its front
// reaches each place in turn, blows there a while in gusts, and dies away. What floats drifts with it, here in the
// engine (the fish, the crumbs, the bubbles); what stands leans, and what lies loose is carried along
// (src/tank/draw/water/current-view.ts).
import { drawCount, within } from '../chance.ts';
import type { Random } from '../chance.ts';
import { smooth } from '../easing.ts';
import { STEP } from './place.ts';
import type { Current, Tank, World } from './types.ts';

/** A current, drawn anew each time. Seconds to the first and between two; how strong it is, a share of the strongest;
 * how fast its front crosses, in pixels a second; how long it blows at a place, in seconds, and when it blows hardest
 * there, a share of that; its gusts, how many and how much weaker it is between two. */
const CURRENT = {
    first: [14, 50],
    wait: [35, 110],
    force: [0.4, 1],
    speed: [180, 460],
    took: [6, 13],
    peak: [0.2, 0.5],
    gusts: { count: [1, 4], drop: [0.15, 0.6] }
} as const;

/** How fast the strongest current carries a fish, in pixels a second, by its depth: the far ones the least. */
export const CARRIES = [14, 20, 28] as const;

/** Lets the currents come: the first in its own time. */
export function letCurrents(world: World): void {
    world.currents.next = within(world.currents.random, CURRENT.first);
}

/** A current through this tank, from one side or the other, its front there at `t0`. */
export function drawCurrent(random: Random, tank: Pick<Tank, 'left' | 'right'>, t0: number): Current {
    const isRightward = random() < 0.5;
    return {
        way: isRightward ? 1 : -1,
        from: isRightward ? tank.left : tank.right,
        t0,
        force: within(random, CURRENT.force),
        speed: within(random, CURRENT.speed),
        took: within(random, CURRENT.took),
        peak: within(random, CURRENT.peak),
        gusts: { count: drawCount(random, CURRENT.gusts.count), drop: within(random, CURRENT.gusts.drop) }
    };
}

/** Seconds a current's front takes to reach this place across. */
export function reachedIn({ from, speed }: Current, x: number): number {
    return Math.abs(x - from) / speed;
}

/** How hard a current blows at a place, from 0 to 1, `share` of the way through its time there: it rises to its
 * hardest and dies away, in gusts. */
export function swell({ peak, gusts }: Current, share: number): number {
    if (share <= 0 || share >= 1) return 0;
    const risen = share < peak ? share / peak : (1 - share) / (1 - peak);
    const lull = gusts.drop * Math.cos(Math.PI * gusts.count * share) ** 2;
    return smooth(risen) * (1 - lull);
}

/** How hard the water flows at this place across now: from -1, the strongest to the left, to 1, to the right; 0 with
 * no current there. */
export function flowAt({ currents: { now }, t }: Pick<World, 'currents' | 't'>, x: number): number {
    if (!now) return 0;
    return now.way * now.force * swell(now, (t - now.t0 - reachedIn(now, x)) / now.took);
}

/** One step of the currents: the next one comes when its wait is out, the one passing goes once it has died away at
 * the far side. */
export function passCurrents(world: World): void {
    const { currents, tank, t } = world;
    const { now, random } = currents;
    if (now) {
        const farSide = now.way > 0 ? tank.right : tank.left;
        if (t - now.t0 < reachedIn(now, farSide) + now.took) return;
        currents.now = undefined;
        currents.next = within(random, CURRENT.wait);
        return;
    }
    currents.next -= STEP;
    if (currents.next <= 0) currents.now = drawCurrent(random, tank, t);
}
