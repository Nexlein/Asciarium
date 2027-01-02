// The planes' parallax (docs/design/tank.md, "The tank's look"): each plane of the tank drifts against a mouse, the near
// ones most, easing toward where it points; a fish's card follows the drift of its fish's plane. A plane's transform is
// written only when it moves: once they settle, the planes cost nothing.
import type { Depth } from '../world/sim.ts';

/** How far each plane drifts against the pointer, back to front: the near ones move most. The keys are the planes'
 * classes in index.html. */
export const DRIFT = {
    'plane-far': 0.25,
    'plane-mid': 0.5,
    'plane-floor': 0.7,
    'plane-near': 0.9,
    'plane-front': 1.6
} as const;
/** The planes the fish swim in, by depth: far, middle, near. */
const FISH_PLANES = ['plane-far', 'plane-mid', 'plane-near'] as const;
/** The near fish's depth: their plane holds the bubbles, the crumbs and the plankton. */
export const NEAR = 2;
/** How far a plane of drift 1 moves with the mouse at the tank's edge, in pixels, each way. */
export const PARALLAX = { x: 14, y: 8 } as const;
/** How fast the planes ease toward the mouse: the share of the way left they go in a second is 1 - e^-2.4. */
const EASE = 2.4;

export interface Parallax {
    /** A mouse at this point of a tank this big, in pixels from its top left corner: the planes set off toward it. */
    aim(x: number, y: number, width: number, height: number): void;
    /** The planes ease toward the mouse for this many seconds, and move: once a frame. */
    ease(seconds: number): void;
    /** How far the plane of the fish at this depth has drifted, in pixels. */
    shift(depth: Depth): { x: number; y: number };
}

export function createParallax(tank: HTMLElement): Parallax {
    const planes = Object.entries(DRIFT).flatMap(([name, drift]) =>
        [...tank.querySelectorAll(`.${name}`)]
            .filter((plane) => plane instanceof HTMLElement)
            .map((plane) => ({ plane, drift, moved: '' }))
    );
    // Where the mouse points from, -1 to 1 each way, and where the planes have got to
    const look = { x: 0, y: 0, toX: 0, toY: 0 };
    const drifted = (drift: number) => ({ x: -look.x * PARALLAX.x * drift, y: -look.y * PARALLAX.y * drift });
    return {
        aim(x, y, width, height) {
            look.toX = (x / (width || 1)) * 2 - 1;
            look.toY = (y / (height || 1)) * 2 - 1;
        },
        ease(seconds) {
            const ease = 1 - Math.exp(-seconds * EASE);
            look.x += (look.toX - look.x) * ease;
            look.y += (look.toY - look.y) * ease;
            for (const layer of planes) {
                const { x, y } = drifted(layer.drift);
                const moved = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
                if (moved === layer.moved) continue;
                layer.plane.style.transform = moved;
                layer.moved = moved;
            }
        },
        shift: (depth) => drifted(DRIFT[FISH_PLANES[depth]])
    };
}
