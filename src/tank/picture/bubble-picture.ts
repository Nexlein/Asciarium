// The bubbles of a fish's picture and of its sticker (docs/adr/0087-share-and-take-a-fish-away.md), painted where
// postcard.ts and sticker.ts lay them: each in characters, in pixels or in low poly, the same drawings as the tank's
// own (src/tank/draw/water/bubbles-and-crumbs.ts), in their tones (src/styles/tank/creatures.css,
// src/styles/tank/low-poly.css).
import { facetBubble, pixelBubble } from '../draw/water/bubbles-and-crumbs.ts';
import { motifShapes } from '../low-poly/svg.ts';
import { BUBBLE_LINE } from '../pixel-art/motifs.ts';
import { pathsOf, PIXEL, TONES } from '../pixel-art/rows.ts';
import { MONO_BASELINE } from '../world/glyphs.ts';
import { paintShapes, silhouette, TONED } from './canvas.ts';
import type { Shape } from './canvas.ts';
import { POSTCARD } from './postcard.ts';
import type { Bubble } from './postcard.ts';

/** What a bubble is drawn with: its shapes in a square box, how many units of theirs wide, and how many pixels a unit
 * is in the tank. */
interface Drawing {
    wide: number;
    unit: number;
    shapes: Shape[];
}

/** A bubble and its drawing, unless it is a character. */
export type PaintedBubble = Bubble & { drawing: Drawing | undefined };

/** This bubble with its drawing, its shapes in their colours: `mixed` gives a share of a bubble's colour, mixed with
 * another. */
export function paintedBubble(bubble: Bubble, mixed: (share: number, other: string) => string): PaintedBubble {
    const toned = (tone: keyof typeof TONED) => mixed(TONED[tone].share, TONED[tone].mixed);
    const drawingOf = (): Drawing | undefined => {
        if (bubble.style === 'ascii') return undefined;
        if (bubble.style === 'pixel') {
            const rows = pixelBubble(bubble.glyph);
            const shapes = Array.from(pathsOf(rows), ([letter, d]) => {
                const tone = TONES[letter];
                return { d, colour: tone === 'light' || tone === 'dark' ? toned(tone) : mixed(100, 'transparent') };
            });
            return { wide: rows.length, unit: PIXEL, shapes };
        }
        const motif = facetBubble(Math.random, bubble.glyph);
        const shapes = motifShapes(motif).map(({ d, shade, tone }) => ({
            d,
            colour: shade ? mixed(shade.own, shade.toward) : toned(tone),
            isThin: tone === 'glow'
        }));
        return { wide: motif.wide, unit: 1, shapes };
    };
    return { ...bubble, drawing: drawingOf() };
}

/** Paints these bubbles in this colour, unless they are drawn in their own, each on the glow the canvas is set to, if
 * it is; `font` gives the canvas's font at a size. */
export function paintBubbles(
    context: CanvasRenderingContext2D,
    bubbles: readonly PaintedBubble[],
    colour: string,
    font: (size: number) => string
): void {
    context.textAlign = 'center';
    context.fillStyle = colour;
    const glows = context.shadowBlur > 0;
    for (const { x, y, size, glyph, drawing } of bubbles) {
        if (!drawing) {
            context.font = font(size);
            context.fillText(glyph, x, y);
            continue;
        }
        const unit = (drawing.unit * size) / BUBBLE_LINE;
        const half = (drawing.wide * unit) / 2;
        // Its middle where a character's box has its own
        const at = { x: x - half, y: y - MONO_BASELINE * size - half, unit };
        // Its glow is thrown by all its shapes as one, painted past the picture's side: they let light through, so
        // that one would show under them
        if (glows) {
            context.save();
            context.shadowOffsetX = 2 * POSTCARD.width * POSTCARD.scale;
            paintShapes(context, silhouette(drawing.shapes), { ...at, x: at.x - 2 * POSTCARD.width });
            context.restore();
        }
        context.save();
        context.shadowColor = 'transparent';
        paintShapes(context, drawing.shapes, at);
        context.restore();
    }
}
