// The tank's room (docs/adr/0018-tank-engine.md): where the fish swim and where bubbles pop, the boxes the card keeps
// clear of, and the page's measures that the world, the drawing and the light share: how far a plane overhangs the
// tank, the surface's height, the page's monospace. Reads the page only when the tank is laid out (tank.ts).
import type { Box, Tank } from './sim.ts';

/** How far a plane overhangs the tank on each side (.plane in src/styles/tank.css): world points sit this far in. */
export const OVERHANG = 24;

/** The surface's height, in pixels from the tank's top (.tank-surface in src/styles/tank.css): bubbles pop under it,
 * and the light keeps off it. */
export const SURFACE = 26;

/** The page's monospace with its fallbacks, as --font-mono in src/styles/tokens.css: the fish's, and the light's. */
export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

/** How far the fish keep from the tank's sides, in pixels. */
const SIDE_MARGIN = 16;
/** How far past a wall a fish swims before nothing of it shows: the margin, and its glow (render.ts). */
export const OUT_BEYOND = SIDE_MARGIN + OVERHANG;
/** How far the fish keep above the tank's floor: 190 pixels, or a share of its height in a short tank. */
const FLOOR_BAND = { most: 190, share: 0.3 } as const;
/** How far the fish keep below the tank's top: 130 pixels, or a share of its height in a short tank; further down
 * under a taller bar. */
const SURFACE_BAND = { most: 130, share: 0.25 } as const;
/** Where an anemone lets its bubbles out, from its box's top left corner, in pixels: just above its core. */
const VENT = { x: 4, y: -20 } as const;
/** How far round the bar's controls a bubble pops under them, in pixels: about a bubble's width. */
const BAR_MARGIN = 8;

/** Where the fish swim and where bubbles pop, in a tank this big: below the surface and the bar, above the floor. A
 * short tank (a phone on its side) keeps them in less room, so they still have some to swim in; a bar that larger
 * text makes taller, or puts on two rows, pushes them down. */
export function bounds(width: number, height: number, bar?: Tank['bar']): Tank {
    const bottom = height - Math.min(FLOOR_BAND.most, height * FLOOR_BAND.share);
    return {
        left: SIDE_MARGIN,
        right: width - SIDE_MARGIN,
        // Never below the floor's line: a short tank under a tall bar leaves the fish one lane
        top: Math.min(Math.max(Math.min(SURFACE_BAND.most, height * SURFACE_BAND.share), bar?.bottom ?? 0), bottom),
        bottom,
        surface: SURFACE,
        bar
    };
}

/** The stretch of water the bar's controls float on, in the tank's pixels, a bubble's width round them; undefined
 * without them. The bar and the tank both start at the page's top, so they scroll together. */
export function barOver(bar: HTMLElement | null, tank: HTMLElement): Tank['bar'] {
    const boxes = [...(bar?.querySelector('.bar-controls')?.children ?? [])].map((control) =>
        control.getBoundingClientRect()
    );
    if (boxes.length === 0) return undefined;
    const origin = tank.getBoundingClientRect();
    return {
        left: Math.min(...boxes.map((box) => box.left)) - origin.left - BAR_MARGIN,
        right: Math.max(...boxes.map((box) => box.right)) - origin.left + BAR_MARGIN,
        bottom: Math.max(...boxes.map((box) => box.bottom)) - origin.top + BAR_MARGIN
    };
}

/** Where the seabed's anemones in sight let bubbles out, from just above their core, and a chest from the middle of its
 * top, in a tank this wide (offsets in their plane, which overhangs the tank); the page's own anemones, hidden until
 * the seabed is drawn, let none. */
export function ventsIn(tank: HTMLElement, width: number): { x: number; y: number }[] {
    return [...tank.querySelectorAll<HTMLElement>('.seabed .anemone, .seabed .seabed-chest')]
        .filter((vent) => vent.offsetParent)
        .map((vent) => {
            const { x, y } = vent.classList.contains('anemone') ? VENT : { x: vent.offsetWidth / 2, y: 0 };
            return { x: vent.offsetLeft - OVERHANG + x, y: vent.offsetTop - OVERHANG + y };
        })
        .filter(({ x }) => x >= 0 && x <= width);
}

/** An element's box in the tank, as laid out: the words', which the card and the light keep clear of. */
export function boxOf(element: HTMLElement): Box {
    return {
        left: element.offsetLeft,
        top: element.offsetTop,
        width: element.offsetWidth,
        height: element.offsetHeight
    };
}
