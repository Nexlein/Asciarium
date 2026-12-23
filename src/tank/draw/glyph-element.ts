// A character of a fish's line in the page, with the bone it carries (king.ts): its ribs and the eye's light are drawn
// by the styles (src/styles/tank/king.css), so its text stays the line's; the crown stands on the skull, its pixels an
// SVG and its characters written by the styles too (crown.ts).
import { pixelArt } from '../pixel-art/svg.ts';
import type { Pixels } from '../pixel-art/rows.ts';
import { elapsed } from './crown.ts';
import type { Crown } from './crown.ts';
import { tint } from './hues.ts';
import type { Glyph } from './line.ts';

/** The light that glints on the crown's tips: a spark with four points, finer than the crown's pixels. */
const SPARK: Pixels = {
    rows: ['...l...', '...l...', '..lll..', 'lllllll', '..lll..', '...l...', '...l...'],
    palette: { l: '#fffbe6' }
};

/** The crown's drawing in pixels, as wide as its columns. */
function crownPixels(pixels: Pixels): SVGSVGElement {
    const svg = pixelArt(pixels, 'crown-pixels');
    svg.style.setProperty('--columns', String(pixels.rows[0]!.length));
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

function crownElement({ lean, gold, jewel, pixels, marks, glints }: Crown): HTMLElement {
    const crown = document.createElement('span');
    crown.className = 'crown';
    crown.style.setProperty('--back', `${lean}deg`);
    crown.style.setProperty('--gold-hue', gold.toFixed(1));
    if (pixels) crown.append(crownPixels(pixels));
    for (const mark of marks) {
        const element = set(crownCharacter(mark.character), mark);
        if (mark.jewel) {
            element.classList.add('fish-part');
            tint(element, jewel);
        } else element.classList.add('crown-gold');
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
    if (!bone) {
        delete element.dataset.bone;
        return;
    }
    element.dataset.bone = bone.kind;
    element.dataset.facing = bone.facing;
    if (bone.kind === 'rib') element.style.setProperty('--rib', String(bone.size));
    if (bone.kind === 'skull') element.append(crownElement(bone.crown));
}

/** An element for this character, moved by its body's wave and as its fish turns (.fish-glyph in
 * src/styles/tank/creatures.css). */
export function glyphElement(glyph: Glyph): HTMLElement {
    const element = document.createElement('span');
    element.className = 'fish-glyph';
    writeGlyph(element, glyph);
    return element;
}
