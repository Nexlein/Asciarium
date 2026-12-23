// A character of a fish's line in the page, with the bone it carries (king.ts): its ribs and the eye's light are drawn
// by the styles (src/styles/tank/king.css), so its text stays the line's; the crown is pixel art on the skull.
import { pixelArt } from '../pixel-art/svg.ts';
import { CROWN_ART } from './king.ts';
import type { Glyph } from './line.ts';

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
    if (bone.kind === 'skull') element.append(pixelArt(CROWN_ART, 'crown'));
}

/** An element for this character, moved by its body's wave and as its fish turns (.fish-glyph in
 * src/styles/tank/creatures.css). */
export function glyphElement(glyph: Glyph): HTMLElement {
    const element = document.createElement('span');
    element.className = 'fish-glyph';
    writeGlyph(element, glyph);
    return element;
}
