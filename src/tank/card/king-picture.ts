// The bones of the owner's fish on its picture (docs/adr/0068-the-owner-s-fish.md): what src/styles/tank/king.css draws
// in the page around the characters of its line, drawn on the canvas from the same measures
// (src/tank/draw/king.ts, src/tank/draw/crown.ts).
import { CROWN } from '../draw/crown.ts';
import type { Crown } from '../draw/crown.ts';
import { RIB } from '../draw/king.ts';
import type { Bone } from '../draw/king.ts';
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

/** The crown's colours for its characters, as the page shows them: its gold, and its jewels'. */
export interface CrownInks {
    gold: string;
    jewel: string;
}

/** The crown on the skull, standing on the middle of its foot. */
function paintCrown(
    context: CanvasRenderingContext2D,
    { lean, pixels, marks }: Crown,
    { x, middle, size }: Spot,
    font: (size: number) => string,
    inks: CrownInks
): void {
    context.save();
    context.translate(x + CROWN.along * size, middle + (CROWN.down - 0.5) * size);
    context.rotate((-lean * Math.PI) / 180);
    if (pixels) {
        const { rows, palette } = pixels;
        context.save();
        context.scale(CROWN.pixel * size, CROWN.pixel * size);
        context.translate(-rows[0]!.length / 2, -rows.length);
        // One path for each colour: no line shows between two of its pixels, leaning as they are
        for (const [letter, d] of pathsOf(rows)) {
            const path = new Path2D(d);
            context.fillStyle = palette[letter]!;
            // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- a canvas, not an array
            context.fill(path);
        }
        context.restore();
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
    return bone.kind === 'skull' ? bone.crown.marks.map(({ character }) => character) : [];
}

/** Draws what this bone adds to its character, already drawn. The eye's light is the glow the whole fish stands on. */
export function paintBone(
    context: CanvasRenderingContext2D,
    bone: Bone,
    spot: Spot,
    font: (size: number) => string,
    inks: CrownInks | undefined
): void {
    if (bone.kind === 'rib') paintRibs(context, bone.size, spot, font);
    if (bone.kind === 'skull' && inks) paintCrown(context, bone.crown, spot, font, inks);
}
