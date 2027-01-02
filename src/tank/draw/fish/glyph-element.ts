// A character of a fish's line in the page, with the bone it carries (king.ts): its ribs and the eye's light are drawn
// by the styles (src/styles/tank/king.css), so its text stays the line's; the crown stands on the skull, its pixels an
// SVG and its characters written by the styles too (crown.ts). In a style that is drawn, the character is there but not
// seen, its part of the drawing an SVG in its place (skeleton.ts, faceted-skeleton.ts).
import { visitLight } from '../../low-poly/light.ts';
import { facetArt } from '../../low-poly/svg.ts';
import { drawing, pixelArt } from '../../pixel-art/svg.ts';
import type { FishParts } from '../../../../shared/fish.ts';
import type { Pixels } from '../../pixel-art/rows.ts';
import { elapsed } from '../king/crown.ts';
import type { Crown } from '../king/crown.ts';
import { crownPaints } from '../king/faceted-crown.ts';
import { bonePaints } from '../king/faceted-skeleton.ts';
import type { FacetDrawing } from '../king/faceted-skeleton.ts';
import { inColour } from '../../colours/hues.ts';
import { crownOf } from '../king/king.ts';
import type { Glyph } from './line.ts';
import type { Drawing } from '../king/skeleton.ts';

/** The light that glints on the crown's tips: a spark with four points, finer than the crown's pixels. */
const SPARK: Pixels = {
    rows: ['...l...', '...l...', '..lll..', 'lllllll', '..lll..', '...l...', '...l...'],
    palette: { l: '#fffbe6' }
};

/** The crown's drawing, in pixels or in facets, as wide as its columns. */
function crownDrawing(svg: SVGSVGElement, columns: number): SVGSVGElement {
    svg.style.setProperty('--columns', columns.toFixed(2));
    return svg;
}

/** A character of the crown, which the styles write: the line's text stays the fish's. */
function crownCharacter(character: string): HTMLElement {
    const mark = document.createElement('span');
    mark.className = 'crown-mark';
    mark.dataset.character = character;
    return mark;
}

/** Sets a piece of the crown at its place, from the middle of its foot. */
function set<Piece extends HTMLElement | SVGSVGElement>(piece: Piece, { x, y }: { x: number; y: number }): Piece {
    piece.style.setProperty('--x', `${x.toFixed(3)}em`);
    piece.style.setProperty('--y', `${y.toFixed(3)}em`);
    return piece;
}

/** A character's part of the skeleton as it is drawn, each shape in the colour of the fish's part it names. In facets,
 * facing left, the styles show it mirrored: lit from the other side, it stands in the visit's light as all does. */
function boneDrawing(part: Drawing | FacetDrawing, colours: FishParts['colours'], isMirrored: boolean): SVGSVGElement {
    if (part.style === 'facets') {
        const svg = facetArt(part, bonePaints(colours), 'bone-drawing bone-facets', visitLight(isMirrored));
        svg.style.setProperty('--hinge', part.hinge.map((at) => `${at.toFixed(2)}px`).join(' '));
        return svg;
    }
    return drawing(part, `bone-drawing bone-${part.style}`, (path, { part: of, tone, jaw }) => {
        path.setAttribute('fill', 'currentColor');
        inColour(path, colours[of]);
        if (tone) path.classList.add(`motif-${tone}`);
        if (jaw) path.classList.add('bone-jaw');
    });
}

function crownElement({ foot, lean, gold, jewel, pixels, solid, marks, glints }: Crown): HTMLElement {
    const crown = document.createElement('span');
    crown.className = 'crown';
    crown.style.setProperty('--along', `${foot.along.toFixed(3)}em`);
    crown.style.setProperty('--down', `${foot.down.toFixed(3)}em`);
    crown.style.setProperty('--back', `${lean}deg`);
    crown.style.setProperty('--gold-hue', gold.toFixed(1));
    if (pixels) crown.append(crownDrawing(pixelArt(pixels, 'crown-pixels'), pixels.rows[0]!.length));
    if (solid) crown.append(crownDrawing(facetArt(solid, crownPaints(gold, jewel), 'crown-facets'), solid.wide));
    for (const mark of marks) {
        const element = set(crownCharacter(mark.character), mark);
        if (mark.jewel) inColour(element, jewel);
        else element.classList.add('crown-gold');
        crown.append(element);
    }
    const seconds = performance.now() / 1000;
    for (const glint of glints) {
        const spark = pixelArt(SPARK, 'crown-glint');
        spark.style.setProperty('--every', `${glint.every.toFixed(2)}s`);
        spark.style.setProperty('--since', `${elapsed(glint, seconds).toFixed(2)}s`);
        crown.append(set(spark, glint));
    }
    return crown;
}

/** Writes this character in its element, and its bone in place of the one it carried. */
export function writeGlyph(element: HTMLElement, { character, bone }: Glyph): void {
    element.textContent = character;
    const crown = bone && crownOf(bone);
    element.classList.toggle('fish-crowned', crown !== undefined);
    if (!bone) {
        delete element.dataset.bone;
        return;
    }
    element.dataset.bone = bone.kind;
    element.dataset.facing = bone.facing;
    if (bone.kind === 'rib') element.style.setProperty('--rib', String(bone.size));
    if (bone.kind === 'drawing') element.append(boneDrawing(bone.drawing, bone.colours, bone.facing === 'left'));
    if (crown) element.append(crownElement(crown));
}

/** An element for this character, moved by its body's wave and as its fish turns (.fish-glyph in
 * src/styles/tank/creatures.css). */
export function glyphElement(glyph: Glyph): HTMLElement {
    const element = document.createElement('span');
    element.className = 'fish-glyph';
    writeGlyph(element, glyph);
    return element;
}
