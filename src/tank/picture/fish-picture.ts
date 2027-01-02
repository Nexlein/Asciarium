// A fish on a canvas, in the page's mono font: on its picture (picture.ts) and on its sticker (sticker.ts). Its runs
// side by side, facing either way; the owner's with its bones and its crown (king-picture.ts), as the page draws them.
import type { FishParts } from '../../../shared/fish.ts';
import type { Crown } from '../draw/king/crown.ts';
import { crownPaints } from '../draw/king/faceted-crown.ts';
import { bonePaints } from '../draw/king/faceted-skeleton.ts';
import { crownOf, crownOn } from '../draw/king/king.ts';
import type { Bone } from '../draw/king/king.ts';
import { bonesOf, lineOf, textOf } from '../draw/fish/line.ts';
import type { Facing, Glyph, Look, Run } from '../draw/fish/line.ts';
import { fontIn, wait } from '../screen/font.ts';
import { facetsOf } from '../low-poly/facets.ts';
import type { Facet } from '../low-poly/facets.ts';
import { visitLight } from '../low-poly/light.ts';
import { pathsOf } from '../pixel-art/rows.ts';
import { MONO_BASELINE } from '../world/glyphs.ts';
import { mirrorAbout, TONED } from './canvas.ts';
import type { Shape } from './canvas.ts';
import { charactersOf, paintBone, paintCrown, SEAM } from './king-picture.ts';
import type { CrownInks, Spot } from './king-picture.ts';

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

/** A fish's runs of one colour, from left to right, each with the shapes drawn in its place, if it is the owner's; and
 * the owner's crown. */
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

/** This fish in these colours, facing this way. */
export function inked(fish: Look, facing: Facing, { part, facet, gold }: Inks): Inked {
    const face = (each: Facet): Shape => ({ d: each.d, colour: facet(each), seam: SEAM });
    // What is drawn faces right, then is mirrored (paintLine): lit for that, as in the page (glyph-element.ts)
    const light = visitLight(facing === 'left');
    const drawnBone = (bone: Bone | undefined): Shape[] => {
        if (bone?.kind !== 'drawing') return [];
        const { drawing } = bone;
        if (drawing.style === 'facets') return facetsOf(drawing.faces, bonePaints(fish.colours), light).map(face);
        return drawing.shapes.map(({ d, part: of, tone }) => {
            const { share, mixed } = tone ? TONED[tone] : {};
            const isThin = tone === 'glow';
            return { d, colour: part(fish.colours[of], share, mixed), isThin, seam: isThin ? undefined : SEAM };
        });
    };
    const drawnCrown = ({ pixels, solid, gold: hue, jewel }: Crown): Shape[] => {
        if (solid) return facetsOf(solid.faces, crownPaints(hue, jewel), light).map(face);
        // One path for each colour, and its seam: no line shows between two of its pixels, leaning as they may
        return pixels
            ? Array.from(pathsOf(pixels.rows), ([letter, d]) => ({ d, colour: pixels.palette[letter]!, seam: SEAM }))
            : [];
    };
    const line = lineOf(fish, facing);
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

/** Draws the fish, its runs side by side from the left, the whole line in the middle of this point, `size` pixels a
 * character. */
export function paintLine(
    context: CanvasRenderingContext2D,
    { runs, crown: inks }: Inked,
    mono: string,
    { x: across, y: middle, size }: { x: number; y: number; size: number }
): void {
    context.font = fontOf(mono, WEIGHT.medium, size);
    context.textAlign = 'left';
    const { width } = context.measureText(runs.map(({ glyphs }) => textOf(glyphs)).join(''));
    let x = across - width / 2;
    const font = (tall: number) => fontOf(mono, WEIGHT.medium, tall);
    // A bone's drawing and a crown face right: the other way, each is mirrored in its character's place
    const asItFaces = ({ facing }: NonNullable<Glyph['bone']>, spot: Spot, draw: () => void) => {
        context.save();
        if (facing === 'left') mirrorAbout(context, spot.x + spot.wide / 2);
        draw();
        context.restore();
    };
    // Over the whole line
    let crowned: (() => void) | undefined;
    for (const run of runs) {
        const text = textOf(run.glyphs);
        const wide = context.measureText(text).width;
        // A drawn bone takes its character's place
        const bone = run.glyphs[0]?.bone;
        context.fillStyle = run.colour;
        if (bone?.kind !== 'drawing') context.fillText(text, x, middle + MONO_BASELINE * size);
        if (bone) {
            const spot = { x, wide, middle, size };
            asItFaces(bone, spot, () => paintBone(context, bone, run.shapes, spot, font));
            const crown = crownOf(bone);
            if (crown && inks)
                crowned = () => asItFaces(bone, spot, () => paintCrown(context, crown, spot, font, inks));
        }
        x += wide;
    }
    crowned?.();
}
