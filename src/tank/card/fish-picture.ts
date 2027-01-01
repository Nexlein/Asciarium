// A fish on a canvas, in the page's mono font: on its picture (picture.ts) and on its sticker (sticker.ts). Its runs
// side by side from its tail; the owner's with its bones and its crown (king-picture.ts), as the page draws them, seen
// from its left side.
import type { FishParts } from '../../../shared/fish.ts';
import type { Crown } from '../draw/crown.ts';
import { crownPaints } from '../draw/faceted-crown.ts';
import { bonePaints } from '../draw/faceted-skeleton.ts';
import { crownOf, crownOn } from '../draw/king.ts';
import type { Bone } from '../draw/king.ts';
import { bonesOf, lineOf, textOf } from '../draw/line.ts';
import type { Look, Run } from '../draw/line.ts';
import { fontIn, wait } from '../font.ts';
import { facetsOf } from '../low-poly/facets.ts';
import type { Facet } from '../low-poly/facets.ts';
import { visitLight } from '../low-poly/light.ts';
import { pathsOf } from '../pixel-art/rows.ts';
import type { Shape } from './canvas.ts';
import { charactersOf, paintBone, paintCrown, SEAM, TONED } from './king-picture.ts';
import type { CrownInks, Spot } from './king-picture.ts';
import { MONO_BASELINE } from './postcard.ts';

/** The mono font's weights a picture takes: the words', and the fish's and its name's. */
export const WEIGHT = { regular: 400, medium: 500 } as const;

/** The canvas's font: this weight and size of the mono font, its family as the page names it. */
export const fontOf = (mono: string, weight: number, size: number) => `${weight} ${size}px ${mono}`;

/** How long a fish waits for the font, in milliseconds: a browser opens its share menu on it only within some five
 * seconds of the press, its painting included. */
const PAINT_WAIT = 2500;

/** Once the mono font has come in each weight for these characters, or what of it can come in time. */
export const fontsIn = (mono: string, text: string): Promise<unknown> =>
    Promise.all(Object.values(WEIGHT).map((weight) => fontIn(fontOf(mono, weight, 48), text, wait(PAINT_WAIT))));

/** A fish's runs of one colour, from its tail, each with the shapes drawn in its place, if it is the owner's; and the
 * owner's crown. */
export interface Inked {
    runs: { glyphs: Run['glyphs']; colour: string; shapes: Shape[] }[];
    crown: CrownInks | undefined;
}

/** The colours a fish is drawn in. */
export interface Inks {
    /** A part's, as much of it as this share, in percent, mixed with another. */
    part: (colour: FishParts['colours']['body'], share?: number, other?: string) => string;
    /** A low poly face's. */
    facet: (facet: Facet) => string;
    /** The gold of a crown's characters, by its hue. */
    gold: (hue: number) => string;
}

/** This fish in these colours. */
export function inked(fish: Look, { part, facet, gold }: Inks): Inked {
    const face = (each: Facet): Shape => ({ d: each.d, colour: facet(each), seam: SEAM });
    // The page shows it facing right here: in the visit's light as it falls
    const drawnBone = (bone: Bone | undefined): Shape[] => {
        if (bone?.kind !== 'drawing') return [];
        const { drawing } = bone;
        if (drawing.style === 'facets')
            return facetsOf(drawing.faces, bonePaints(fish.colours), visitLight()).map(face);
        return drawing.shapes.map(({ d, part: of, tone }) => {
            const { share, mixed } = tone ? TONED[tone] : {};
            return { d, colour: part(fish.colours[of], share, mixed), isThin: tone === 'glow' };
        });
    };
    const drawnCrown = ({ pixels, solid, gold: hue, jewel }: Crown): Shape[] => {
        if (solid) return facetsOf(solid.faces, crownPaints(hue, jewel), visitLight()).map(face);
        // One path for each colour: no line shows between two of its pixels, leaning as they may
        return pixels
            ? Array.from(pathsOf(pixels.rows), ([letter, d]) => ({ d, colour: pixels.palette[letter]! }))
            : [];
    };
    const line = lineOf(fish, 'right');
    const crown = crownOn(bonesOf(line));
    return {
        // A character with a bone is a run of its own (line.ts)
        runs: line.map(({ glyphs, colour }) => ({ glyphs, colour: part(colour), shapes: drawnBone(glyphs[0]?.bone) })),
        crown: crown && { gold: gold(crown.gold), jewel: part(crown.jewel), shapes: drawnCrown(crown) }
    };
}

/** The characters this fish is drawn with, for the font to be there before the canvas is. */
export const charactersIn = ({ runs }: Inked): string =>
    [...runs.map(({ glyphs }) => textOf(glyphs)), ...bonesOf(runs).flatMap(charactersOf)].join('');

/** Draws the fish, its runs side by side from its tail, the whole line in the middle of this point, `size` pixels a
 * character. Gives how wide the line is. */
export function paintLine(
    context: CanvasRenderingContext2D,
    { runs, crown: inks }: Inked,
    mono: string,
    { x: across, y: middle, size }: { x: number; y: number; size: number }
): number {
    context.font = fontOf(mono, WEIGHT.medium, size);
    context.textAlign = 'left';
    const { width } = context.measureText(runs.map(({ glyphs }) => textOf(glyphs)).join(''));
    let x = across - width / 2;
    const font = (tall: number) => fontOf(mono, WEIGHT.medium, tall);
    const crowns: { crown: Crown; spot: Spot }[] = [];
    for (const run of runs) {
        const text = textOf(run.glyphs);
        const wide = context.measureText(text).width;
        // A drawn bone takes its character's place
        const bone = run.glyphs[0]?.bone;
        context.fillStyle = run.colour;
        if (bone?.kind !== 'drawing') context.fillText(text, x, middle + MONO_BASELINE * size);
        if (bone) {
            const spot = { x, wide, middle, size };
            paintBone(context, bone, run.shapes, spot, font);
            const crown = crownOf(bone);
            if (crown) crowns.push({ crown, spot });
        }
        x += wide;
    }
    if (inks) for (const { crown, spot } of crowns) paintCrown(context, crown, spot, font, inks);
    return width;
}
