// What there is to see in the water (docs/adr/0080-the-fish-have-a-mind-of-their-own.md): a mouse kept still, a
// creature passing by, a fish just come in. The curious go and look (minds.ts).
import { inSight, middleOf } from './place.ts';
import type { Sight, World } from './types.ts';

/** Seconds a mouse is still before it is something to see; how far it may move and be still, in pixels: a hand shakes
 * a little. */
const STILL = { after: 1.2, within: 8 } as const;
/** Seconds the newest fish, and the owner's, are something new after they came in. */
const NEW = 14;

/** The mouse is over the open water here; undefined, it is not: gone, or over a control or the words. After a tap, it
 * is not trusted for a while, moved or not (frights.ts). */
export function pointAt(world: World, at: { x: number; y: number } | undefined): void {
    const { mouse } = world;
    if (at && mouse && Math.hypot(at.x - mouse.x, at.y - mouse.y) <= STILL.within) return;
    world.mouse = at && { ...at, since: Math.max(world.t, mouse?.since ?? 0) };
}

/** This sight, while it is there to see. */
export function sightOf(world: World, id: string): Sight | undefined {
    return world.sights.find((sight) => sight.id === id);
}

/** All there is to see now. Not the mouse while it holds a fish: its card is there. */
export function sightsIn(world: World): Sight[] {
    const { mouse, t } = world;
    const still = mouse && !world.held && t - mouse.since >= STILL.after;
    return [
        ...(still ? [{ id: `mouse-${mouse.since}`, kind: 'mouse' as const, x: mouse.x, y: mouse.y, reach: 0 }] : []),
        ...world.passers,
        ...world.fish
            .filter((fish) => (fish.marked || fish.gold) && t - fish.came < NEW && inSight(world, fish) && !fish.exit)
            .map((fish) => {
                const { x, y } = middleOf(fish);
                return { id: fish.id, kind: 'fish' as const, x, y, reach: fish.width / 2 };
            })
    ];
}
