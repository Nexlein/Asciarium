// The bones of the owner's fish on its picture (docs/adr/0068-the-owner-s-fish.md): what src/styles/tank/king.css draws
// in the page around the characters of its line, drawn on the canvas from the same measures
// (src/tank/draw/king.ts, src/tank/draw/crown.ts, src/tank/draw/skeleton.ts).
import type { ColouredPart } from '../../../shared/fish.ts';
import { CROWN } from '../draw/crown.ts';
import type { Crown } from '../draw/crown.ts';
import { RIB, crownOf } from '../draw/king.ts';
import type { Bone } from '../draw/king.ts';
import type { Paint } from '../draw/skeleton.ts';
import { pathsOf } from '../pixel-art/rows.ts';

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

/** Flat shapes, each an SVG path in its colour, one of their units this many pixels wide, their top left corner at this
 * point. */
function paintShapes(
    context: CanvasRenderingContext2D,
    shapes: readonly { d: string; colour: string }[],
    { x, y, unit }: { x: number; y: number; unit: number }
): void {
    context.save();
    context.translate(x, y);
    context.scale(unit, unit);
    for (const { d, colour } of shapes) {
        const path = new Path2D(d);
        context.fillStyle = colour;
        // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- a canvas, not an array
        context.fill(path);
    }
    context.restore();
}

/** The colours of its bones, as the page shows them: its crown's characters', gold and its jewels', and a drawn
 * skeleton's, by the fish's part and tone. */
export interface BoneInks {
    gold: string;
    jewel: string;
    shapes: Record<ColouredPart, Record<NonNullable<Paint['tone']> | 'plain', string>>;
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
        const unit = CROWN.pixel * size;
        // One path for each colour: no line shows between two of its pixels, leaning as they may
        const shapes = Array.from(pathsOf(rows), ([letter, d]) => ({ d, colour: palette[letter]! }));
        paintShapes(context, shapes, { x: (-rows[0]!.length / 2) * unit, y: -rows.length * unit, unit });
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

/** Draws what this bone adds to its character, already drawn, or its part of a drawn skeleton, in its character's
 * place. The eye's light is the glow the whole fish stands on. */
export function paintBone(
    context: CanvasRenderingContext2D,
    bone: Bone,
    spot: Spot,
    font: (size: number) => string,
    inks: BoneInks
): void {
    if (bone.kind === 'rib') paintRibs(context, bone.size, spot, font);
    if (bone.kind === 'drawing') {
        const { wide, high, shapes } = bone.drawing;
        const unit = spot.wide / wide;
        const coloured = shapes.map(({ d, part, tone }) => ({ d, colour: inks.shapes[part][tone ?? 'plain'] }));
        paintShapes(context, coloured, { x: spot.x, y: spot.middle - (high / 2) * unit, unit });
    }
}
