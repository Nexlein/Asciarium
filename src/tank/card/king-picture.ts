// The bones of the owner's fish on its picture (docs/adr/0068-the-owner-s-fish.md): what src/styles/tank/king.css draws
// in the page around the characters of its line, drawn on the canvas from the same measures
// (src/tank/draw/king.ts, src/tank/draw/crown.ts, src/tank/draw/skeleton.ts, src/tank/draw/faceted-skeleton.ts).
import { CROWN, sizeOf } from '../draw/crown.ts';
import type { Crown } from '../draw/crown.ts';
import { RIB, crownOf } from '../draw/king.ts';
import type { Bone } from '../draw/king.ts';
import { paintShapes } from './canvas.ts';
import type { Shape } from './canvas.ts';
import { MONO_BASELINE } from './postcard.ts';

/** The tones of a drawn skeleton, or bubble: how much of the colour each takes, and what it is mixed with, as on the
 * tank (.motif-light, .motif-dark and .motif-glow in src/styles/tank/creatures.css). */
export const TONED = {
    light: { share: 50, mixed: '#fff' },
    dark: { share: 60, mixed: '#000' },
    glow: { share: 28, mixed: 'transparent' }
} as const;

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

/** How wide the line round a facet of its bones and its crown is, in their units, as in
 * src/styles/tank/low-poly.css. */
export const SEAM = 0.12;

/** The colours of its crown, as the page shows them: its characters', gold and its jewels', and the shapes it is drawn
 * with, if it is. */
export interface CrownInks {
    gold: string;
    jewel: string;
    shapes: readonly Shape[];
}

/** The crown on the skull, standing on the middle of its foot; drawn once the whole line is, which it stands over. */
export function paintCrown(
    context: CanvasRenderingContext2D,
    crown: Crown,
    { x, middle, size }: Spot,
    font: (size: number) => string,
    inks: CrownInks
): void {
    const { foot, lean, marks } = crown;
    context.save();
    context.translate(x + foot.along * size, middle + (foot.down - 0.5) * size);
    context.rotate((-lean * Math.PI) / 180);
    const { wide, high } = sizeOf(crown);
    const unit = CROWN.pixel * size;
    paintShapes(context, inks.shapes, { x: (-wide / 2) * unit, y: -high * unit, unit });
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

/** Draws what this bone adds to its character, already drawn, or its part of a drawn skeleton, these shapes, in its
 * character's place. The eye's light is the glow the whole fish stands on. */
export function paintBone(
    context: CanvasRenderingContext2D,
    bone: Bone,
    shapes: readonly Shape[],
    spot: Spot,
    font: (size: number) => string
): void {
    if (bone.kind === 'rib') paintRibs(context, bone.size, spot, font);
    if (bone.kind === 'drawing') {
        const { wide, high } = bone.drawing;
        const unit = spot.wide / wide;
        paintShapes(context, shapes, { x: spot.x, y: spot.middle - (high / 2) * unit, unit });
    }
}
