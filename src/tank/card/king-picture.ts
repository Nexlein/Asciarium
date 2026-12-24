// The bones of the owner's fish on its picture (docs/adr/0068-the-owner-s-fish.md): what src/styles/tank/king.css draws
// in the page around the characters of its line, drawn on the canvas from the same measures
// (src/tank/draw/king.ts, src/tank/draw/crown.ts, src/tank/draw/skeleton.ts).
import { CROWN } from '../draw/crown.ts';
import type { Crown } from '../draw/crown.ts';
import { RIB, crownOf } from '../draw/king.ts';
import type { Bone } from '../draw/king.ts';
import { CELL, HIGH } from '../draw/skeleton.ts';
import { pathsOf } from '../pixel-art/rows.ts';
import type { Palette, Rows } from '../pixel-art/rows.ts';

/** How far a character's baseline lies under the middle of its box, in em: the mono font holds 1.025 em over it and
 * 0.275 em under it. Known, not measured: the box's measures on a canvas (`fontBoundingBoxAscent`) come after the
 * oldest Firefox the site runs in (docs/architecture.md). */
export const MONO_BASELINE = 0.375;

/** Where a character of the line stands: its left, its width, its box's middle and its font size, in CSS pixels. */
export interface Spot {
    x: number;
    wide: number;
    middle: number;
    size: number;
}

/** Ribs this long above and below the spine, in the colour the canvas is filled with; `font`, the line's font at a
 * size. */
function paintRibs(
    context: CanvasRenderingContext2D,
    length: number,
    { x, wide, middle, size }: Spot,
    font: (size: number) => string
): void {
    const tall = size * RIB.font;
    context.save();
    context.font = font(tall);
    context.textAlign = 'right';
    for (const [character, foot] of [
        [RIB.above, RIB.foot.above],
        [RIB.below, RIB.foot.below]
    ] as const) {
        context.save();
        // From its foot in the spine: the right side of its box, `foot` of its height down
        context.translate(x + wide / 2 + RIB.from.along * size, middle + RIB.from.down * size);
        context.scale(RIB.wide.least + RIB.wide.more * length, RIB.tall * length);
        context.fillText(character, 0, (0.5 - foot + MONO_BASELINE) * tall);
        context.restore();
    }
    context.restore();
}

/** A drawing in pixels this wide, its top left corner at this point, each letter in its colour. */
function paintPixels(
    context: CanvasRenderingContext2D,
    rows: Rows,
    palette: Palette,
    { x, y, side }: { x: number; y: number; side: number }
): void {
    context.save();
    context.translate(x, y);
    context.scale(side, side);
    // One path for each colour: no line shows between two of its pixels, leaning as they may
    for (const [letter, d] of pathsOf(rows)) {
        const path = new Path2D(d);
        context.fillStyle = palette[letter]!;
        // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- a canvas, not an array
        context.fill(path);
    }
    context.restore();
}

/** The colours of its bones, as the page shows them: its crown's characters', gold and its jewels', and those of the
 * letters of its skeleton in pixels. */
export interface BoneInks {
    gold: string;
    jewel: string;
    pixels: Palette;
}

/** The crown on the skull, standing on the middle of its foot; drawn once the whole line is, which it stands over. */
export function paintCrown(
    context: CanvasRenderingContext2D,
    { foot, lean, pixels, marks }: Crown,
    { x, middle, size }: Spot,
    font: (size: number) => string,
    inks: BoneInks
): void {
    context.save();
    context.translate(x + foot.along * size, middle + (foot.down - 0.5) * size);
    context.rotate((-lean * Math.PI) / 180);
    if (pixels) {
        const { rows, palette } = pixels;
        const side = CROWN.pixel * size;
        paintPixels(context, rows, palette, { x: (-rows[0]!.length / 2) * side, y: -rows.length * side, side });
    }
    context.font = font(CROWN.font * size);
    context.textAlign = 'center';
    context.lineWidth = CROWN.stroke * CROWN.font * size;
    for (const { character, x: across, y: up, jewel } of marks) {
        context.fillStyle = jewel ? inks.jewel : inks.gold;
        context.strokeStyle = context.fillStyle;
        context.fillText(character, across * size, -up * size);
        context.strokeText(character, across * size, -up * size);
    }
    context.restore();
}

/** The characters this bone is drawn with, for the font to be there before the canvas is. */
export function charactersOf(bone: Bone): string[] {
    if (bone.kind === 'rib') return [RIB.above, RIB.below];
    return crownOf(bone)?.marks.map(({ character }) => character) ?? [];
}

/** Draws what this bone adds to its character, already drawn, or its part of the skeleton in pixels, in its character's
 * place. The eye's light is the glow the whole fish stands on. */
export function paintBone(
    context: CanvasRenderingContext2D,
    bone: Bone,
    spot: Spot,
    font: (size: number) => string,
    inks: BoneInks
): void {
    if (bone.kind === 'rib') paintRibs(context, bone.size, spot, font);
    if (bone.kind === 'pixels') {
        const side = spot.wide / CELL;
        paintPixels(context, bone.rows, inks.pixels, { x: spot.x, y: spot.middle - (HIGH / 2) * side, side });
    }
}
