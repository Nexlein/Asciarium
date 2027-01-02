// The page's measures of the tank's room (docs/adr/0018-tank-engine.md): the water the bar's controls float on, where
// the seabed lets bubbles out, and the boxes the card keeps clear of. Reads the page, when the tank is laid out
// (tank.ts); the room itself is bounds.ts's, which the world's Node tests import, so it stays free of the page.
import { OVERHANG } from './bounds.ts';
import type { Box, Tank } from '../world/sim.ts';

/** Where an anemone lets its bubbles out, from its box's top left corner, in pixels: just above its core. */
const VENT = { x: 4, y: -20 } as const;
/** How far round the bar's controls a bubble pops under them, in pixels: about a bubble's width. */
const BAR_MARGIN = 8;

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
    return [...tank.querySelectorAll('.seabed .anemone, .seabed .seabed-chest')]
        .filter((vent) => vent instanceof HTMLElement)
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
