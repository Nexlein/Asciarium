// The bones of the owner's fish on its picture (docs/adr/0068-the-owner-s-fish.md): what src/styles/tank/king.css draws
// in the page around the characters of its line, drawn on the canvas from the same measures (src/tank/draw/king.ts).
import { CROWN, CROWN_ART, RIB } from '../draw/king.ts';
import type { Bone } from '../draw/king.ts';
import { pathsOf } from '../pixel-art/rows.ts';

/** Where a character of the line stands: its left, its width, the line's middle and its font size, in CSS pixels. */
export interface Spot {
    x: number;
    wide: number;
    middle: number;
    size: number;
}

/** Ribs this long above and below the spine, in the colour the canvas is filled with; `font`, the line's font at a
 * size. */
function drawRibs(
    context: CanvasRenderingContext2D,
    length: number,
    { x, wide, middle, size }: Spot,
    font: (size: number) => string
): void {
    const tall = size * RIB.font;
    context.save();
    context.font = font(tall);
    context.textAlign = 'right';
    context.textBaseline = 'alphabetic';
    for (const [character, down, foot] of [
        [RIB.above, -RIB.from.up, RIB.foot],
        [RIB.below, RIB.from.down, 1 - RIB.foot]
    ] as const) {
        const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = context.measureText(character);
        context.save();
        // From where the rib leaves the spine: the right side of its box, `foot` of its height down
        context.translate(x + wide / 2 + RIB.from.along * size, middle + down * size);
        context.scale(RIB.wide.least + RIB.wide.more * length, RIB.tall * length);
        context.fillText(character, 0, (0.5 - foot) * tall + (ascent - descent) / 2);
        context.restore();
    }
    context.restore();
}

/** The crown on the skull, in its own colours. */
function drawCrown(context: CanvasRenderingContext2D, { x, middle, size }: Spot): void {
    const { rows, palette } = CROWN_ART;
    const columns = rows[0]!.length;
    const pixel = (CROWN.width * size) / columns;
    context.save();
    context.translate(
        x + (CROWN.left + CROWN.width / 2) * size,
        middle + (CROWN.top - 0.5) * size + (rows.length * pixel) / 2
    );
    context.rotate((-CROWN.lean * Math.PI) / 180);
    context.scale(pixel, pixel);
    context.translate(-columns / 2, -rows.length / 2);
    // One path for each colour: no line shows between two of its pixels, leaning as they are
    const paths = Array.from(pathsOf(rows), ([letter, d]) => ({ colour: palette[letter]!, path: new Path2D(d) }));
    for (const { colour, path } of paths) {
        context.fillStyle = colour;
        context.fill(path);
    }
    context.restore();
}

/** Draws what this bone adds to its character, already drawn. The eye's light is the glow the whole fish stands on. */
export function drawBone(
    context: CanvasRenderingContext2D,
    bone: Bone,
    spot: Spot,
    font: (size: number) => string
): void {
    if (bone.kind === 'rib') drawRibs(context, bone.size, spot, font);
    if (bone.kind === 'skull') drawCrown(context, spot);
}
