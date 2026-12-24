// The world's bubbles and crumbs drawn into the page: one <span> each, in characters, in pixel art
// (docs/adr/0032-ascii-and-pixel-art-mixed.md) or in low poly (docs/adr/0076-low-poly-on-the-seabed.md), written only
// when its look changes.
import * as facetMotifs from '../low-poly/motifs.ts';
import type { Motif } from '../low-poly/motifs.ts';
import { motifFacets } from '../low-poly/svg.ts';
import * as motifs from '../pixel-art/motifs.ts';
import type { Rows } from '../pixel-art/rows.ts';
import { motifArt } from '../pixel-art/svg.ts';
import { seeded } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { MOTIF_STYLES, styleOf } from '../world/mix.ts';
import type { Mix, MotifStyle } from '../world/mix.ts';
import type { Bubble, Crumb } from '../world/sim.ts';
import { moveTo } from './move.ts';

/** A low poly bubble's radius, in pixels: at its smallest, and how much more at each size (GLYPHS.round), about its
 * character's. */
const RADIUS = { least: 1.3, more: 0.62 } as const;

/** Draws a bubble as its glyph says how round it is (GLYPHS.round), or popped, in one style. */
type BubbleDrawing = (element: HTMLElement, glyph: string) => void;

const inCharacters: BubbleDrawing = (element, glyph) => {
    element.textContent = glyph;
};

/** A bubble in pixels: a rim, two sizes a pixel more, up to a most (src/tank/pixel-art/motifs.ts), or sparks once it
 * pops. */
export function pixelBubble(glyph: string): Rows {
    const size = GLYPHS.round.indexOf(glyph);
    return size < 0 ? motifs.pop(Math.random) : motifs.bubble(Math.floor(size / 2));
}

/** A bubble in low poly: a cut stone, larger at each size, or shards once it pops. */
export function facetBubble(random: Random, glyph: string): Motif {
    const size = GLYPHS.round.indexOf(glyph);
    return size < 0 ? facetMotifs.pop(random) : facetMotifs.bubble(random, RADIUS.least + RADIUS.more * size);
}

const inPixels: BubbleDrawing = (element, glyph) => element.replaceChildren(motifArt(pixelBubble(glyph)));

/** In low poly: the same cut stone as it grows, or shards once it pops. */
function inFacets(): BubbleDrawing {
    const seed = Math.floor(Math.random() * 2 ** 31);
    return (element, glyph) => element.replaceChildren(motifFacets(facetBubble(seeded(seed), glyph)));
}

/** A new bubble's drawing in this style. */
export const bubbleIn = (style: MotifStyle): BubbleDrawing =>
    ({ ascii: () => inCharacters, pixel: () => inPixels, facets: inFacets })[style]();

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
 * motif written as it changes. Each draws its style from the visit's mix. */
export function bubbleDrawer(plane: HTMLElement, mix: Mix): (bubbles: readonly Bubble[]) => void {
    return keyedDrawer<Bubble, { element: HTMLElement; glyph: string; draw: BubbleDrawing }>(
        plane,
        (bubble) => {
            const element = document.createElement('span');
            element.className = 'bubble';
            element.classList.toggle('bubble-marked', bubble.marked);
            element.classList.toggle('bubble-gold', bubble.gold);
            element.style.setProperty('--glow', bubble.glow.toFixed(2));
            return { element, glyph: '', draw: bubbleIn(styleOf(mix, Math.random, MOTIF_STYLES)) };
        },
        (drawn, bubble) => {
            if (drawn.glyph === bubble.glyph) return;
            drawn.draw(drawn.element, bubble.glyph);
            drawn.glyph = bubble.glyph;
        }
    );
}

/** Draws the world's crumbs into `plane` (docs/adr/0038-feeding-the-fish.md): a span for each, its middle on the
 * crumb's point, faded as it fades on the sand. Each draws its style from the visit's mix: in characters, as big as its
 * crumb, in pixels or in low poly. */
export function crumbDrawer(plane: HTMLElement, mix: Mix): (crumbs: readonly Crumb[]) => void {
    return keyedDrawer<Crumb, { element: HTMLElement; opacity: number }>(
        plane,
        (crumb) => {
            const element = document.createElement('span');
            element.className = 'crumb';
            const style = styleOf(mix, Math.random, MOTIF_STYLES);
            if (style === 'pixel') element.append(motifArt(motifs.crumb(Math.random)));
            else if (style === 'facets') element.append(motifFacets(facetMotifs.crumb(Math.random)));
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
