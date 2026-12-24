// The world's bubbles and crumbs drawn into the page: one <span> each, in characters or in pixel art
// (docs/adr/0032-ascii-and-pixel-art-mixed.md), written only when its look changes.
import * as motifs from '../pixel-art/motifs.ts';
import { motifArt } from '../pixel-art/svg.ts';
import { GLYPHS } from '../world/glyphs.ts';
import type { Bubble, Crumb } from '../world/sim.ts';
import { moveTo } from './move.ts';

/** A bubble's look in pixels: a rim as wide as its character is round (GLYPHS.round, two characters a pixel more, up
 * to a most, src/tank/pixel-art/motifs.ts), or sparks once it pops (docs/adr/0032-ascii-and-pixel-art-mixed.md). */
function bubbleMotif(glyph: string): SVGSVGElement {
    const size = GLYPHS.round.indexOf(glyph);
    return motifArt(size < 0 ? motifs.pop(Math.random) : motifs.bubble(Math.floor(size / 2)));
}

/** Draws things of the world that come and go into `plane`, by id: a span for each new one (`make`), brought up to
 * date (`update`) and moved to its point each frame, gone with its thing. */
function keyedDrawer<Thing extends { id: number; x: number; y: number }, Shown extends { element: HTMLElement }>(
    plane: HTMLElement,
    make: (thing: Thing) => Shown,
    update: (drawn: Shown, thing: Thing) => void
): (things: readonly Thing[]) => void {
    const shown = new Map<number, Shown>();
    return (things) => {
        const live = new Set<number>();
        for (const thing of things) {
            live.add(thing.id);
            let drawn = shown.get(thing.id);
            if (!drawn) {
                drawn = make(thing);
                plane.append(drawn.element);
                shown.set(thing.id, drawn);
            }
            update(drawn, thing);
            moveTo(drawn.element, thing.x, thing.y);
        }
        for (const [id, { element }] of shown) {
            if (live.has(id)) continue;
            element.remove();
            shown.delete(id);
        }
    };
}

/** Draws the world's bubbles into `plane`: a span for each, its halo as wide as the bubble's own, its character or
 * motif written as it changes. Each draws whether it shows in characters or in pixels, by the visit's share of
 * pixels. */
export function bubbleDrawer(plane: HTMLElement, pixelShare: number): (bubbles: readonly Bubble[]) => void {
    return keyedDrawer<Bubble, { element: HTMLElement; glyph: string; pixels: boolean }>(
        plane,
        (bubble) => {
            const element = document.createElement('span');
            element.className = 'bubble';
            element.classList.toggle('bubble-marked', bubble.marked);
            element.classList.toggle('bubble-gold', bubble.gold);
            element.style.setProperty('--glow', bubble.glow.toFixed(2));
            return { element, glyph: '', pixels: Math.random() < pixelShare };
        },
        (drawn, bubble) => {
            if (drawn.glyph === bubble.glyph) return;
            if (drawn.pixels) drawn.element.replaceChildren(bubbleMotif(bubble.glyph));
            else drawn.element.textContent = bubble.glyph;
            drawn.glyph = bubble.glyph;
        }
    );
}

/** Draws the world's crumbs into `plane` (docs/adr/0038-feeding-the-fish.md): a span for each, its middle on the
 * crumb's point, faded as it fades on the sand. Each draws whether it shows in characters, as big as its crumb, or in
 * pixels, by the visit's share of pixels. */
export function crumbDrawer(plane: HTMLElement, pixelShare: number): (crumbs: readonly Crumb[]) => void {
    return keyedDrawer<Crumb, { element: HTMLElement; opacity: number }>(
        plane,
        (crumb) => {
            const element = document.createElement('span');
            element.className = 'crumb';
            if (Math.random() < pixelShare) element.replaceChildren(motifArt(motifs.crumb(Math.random)));
            else {
                element.textContent = crumb.glyph;
                element.style.setProperty('--size', crumb.size.toFixed(2));
            }
            return { element, opacity: 1 };
        },
        (drawn, crumb) => {
            if (drawn.opacity === crumb.opacity) return;
            drawn.element.style.opacity = crumb.opacity.toFixed(2);
            drawn.opacity = crumb.opacity;
        }
    );
}
