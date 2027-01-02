// A fish's line as it turns round (docs/adr/0027-a-fish-turns-round-in-its-own-way.md): where each character is drawn,
// and how, at each moment of the turn (src/tank/world/turns.ts), then written in the page.
import type { FishSegment } from '../../../../shared/fish.ts';
import { poseOf } from '../../world/turns.ts';
import type { Turn } from '../../world/turns.ts';
import { writeGlyph } from './glyph-element.ts';
import { inColour } from '../../colours/hues.ts';
import { crownOf } from '../king/king.ts';
import { lineOf } from './line.ts';
import type { Glyph, Look } from './line.ts';
import { placeFromHead } from './line-element.ts';

/** A character of a turning fish, in its part's colour. */
type TurnCharacter = Glyph & { colour: FishSegment['colour'] };

/** A fish's characters from its head: as it faces now, and as it will face round. */
export interface TurnCharacters {
    now: readonly TurnCharacter[];
    turned: readonly TurnCharacter[];
}

export function turnCharacters(fish: Look, facing: 'right' | 'left'): TurnCharacters {
    const fromHead = (way: 'right' | 'left') => {
        const line = lineOf(fish, way).flatMap(({ glyphs, colour }) => glyphs.map((glyph) => ({ ...glyph, colour })));
        return way === 'right' ? line.toReversed() : line;
    };
    return { now: fromHead(facing), turned: fromHead(facing === 'right' ? 'left' : 'right') };
}

/** A character of a turning fish as drawn: moved from its place in the line (pixels: across the screen, down), scaled,
 * behind the others (-2), level (0) or in front (2), one more with the crown on, the character shown there in its
 * part's colour, with its bone unless it is scrambled, hazed into the water and glowing, each from 0 to 1. */
export interface GlyphLook {
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
    layer: number;
    glyph: Glyph;
    colour: FishSegment['colour'];
    haze: number;
    flash: number;
}

/** How finely a turning character's haze and glow are drawn: each new step paints it again, a move does not. */
const HAZE_STEPS = 20;
const FLASH_STEPS = 10;

/** Each character of a fish `seconds` into its turn (turns.ts), from left to right as its line is written facing its
 * way. */
export function turnLooks(
    characters: TurnCharacters,
    facing: 'right' | 'left',
    turn: Turn,
    seconds: number
): GlyphLook[] {
    const way = facing === 'right' ? 1 : -1;
    return Array.from({ length: turn.count }, (_unused, at) => {
        const pose = poseOf(turn, placeFromHead(at, turn.count, facing), seconds);
        const shown = (pose.turned ? characters.turned : characters.now)[pose.shown]!;
        const glyph: Glyph = pose.noise === undefined ? shown : { character: pose.noise };
        return {
            x: way * pose.dx,
            y: pose.dy,
            scaleX: pose.scaleX,
            scaleY: pose.scaleY,
            // Its crown over the rest of its skull (.fish-crowned in src/styles/tank/king.css)
            layer: Math.sign(Math.round(pose.depth * 4)) * 2 + (glyph.bone && crownOf(glyph.bone) ? 1 : 0),
            glyph,
            colour: shown.colour,
            haze: Math.round(pose.haze * HAZE_STEPS) / HAZE_STEPS,
            flash: Math.round(pose.flash * FLASH_STEPS) / FLASH_STEPS
        };
    });
}

/** Writes each character of a turning fish's line as `looks` say (.fish-turning in src/styles/tank/creatures.css), only
 * what changed since `before`: a character is a part of its own, so it may take another's colour. */
export function turnAt(
    glyphs: readonly HTMLElement[],
    looks: readonly GlyphLook[],
    before: readonly GlyphLook[]
): void {
    glyphs.forEach((glyph, at) => {
        const look = looks[at];
        const was = before[at];
        if (!look) return;
        const { style } = glyph;
        if (look.x !== was?.x || look.y !== was.y || look.scaleX !== was.scaleX || look.scaleY !== was.scaleY)
            style.transform = `translate(${look.x.toFixed(2)}px, ${look.y.toFixed(2)}px) scale(${look.scaleX.toFixed(3)}, ${look.scaleY.toFixed(3)})`;
        if (look.layer !== was?.layer) style.zIndex = String(look.layer);
        if (look.glyph.character !== was?.glyph.character || look.glyph.bone !== was.glyph.bone)
            writeGlyph(glyph, look.glyph);
        if (look.colour !== was?.colour || look.haze !== was?.haze) {
            inColour(glyph, look.colour);
            glyph.classList.toggle('fish-hazed', look.haze > 0);
            style.setProperty('--haze', `${(look.haze * 100).toFixed(1)}%`);
        }
        if (look.flash !== was?.flash)
            style.textShadow = look.flash > 0 ? `0 0 ${(0.4 * look.flash).toFixed(3)}em currentColor` : '';
    });
}
