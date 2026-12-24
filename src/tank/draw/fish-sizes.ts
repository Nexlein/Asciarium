// How big a fish and the name under it are drawn on this screen (docs/adr/0018-tank-engine.md), and how far that name
// moves along to stay in the tank. Widths are measured on a canvas: the page's layout is not read.
import type { Fish } from '../../../shared/fish.ts';
import { isOwners, ownersTag } from '../../../shared/owner.ts';
import { device, screen } from '../screen.ts';
import type { Member } from '../world/cast.ts';
import { MONO } from '../world/glyphs.ts';
import { clamp } from '../world/sim.ts';
import type { Depth } from '../world/sim.ts';
import { lengthOf } from './line.ts';
import type { Look } from './line.ts';

/** A fish's font size on each plane, far to near, in pixels: on a wide screen, on a phone (14 at least there, as
 * docs/adr/0010-accessibility-and-motion.md asks). */
const FISH_SIZE = { wide: [14, 18, 23], phone: [14, 16, 19] } as const;

/** The fish's weight and font, as .fish in src/styles/tank/creatures.css, at 100 px. */
export const FISH_WEIGHT = 500;
const MEASURED_FONT = `${FISH_WEIGHT} 100px ${MONO}`;

/** The name under a fish, as .fish-name in src/styles/tank/creatures.css: its family (--font-sans in tokens.css), its
 * weight, its size in pixels on a wide screen and on a phone, and its letter spacing, in ems. */
export const NAME = {
    family: '"Schibsted Grotesk Variable", system-ui, sans-serif',
    weight: 600,
    size: { wide: 12, phone: 14 },
    spacing: 0.01
} as const;
/** The tag after the owner's name, as .fish-owner in src/styles/tank/king.css: its size, in em of the name; how far it
 * stands from it and its padding on each side, in em of its own. */
export const TAG = { size: 0.8, gap: 0.5, padding: 0.45 } as const;
/** How far the name keeps from the tank's sides, in pixels: more than its plane drifts with the mouse (parallax.ts). */
const NAME_MARGIN = 8;

/** The name's font at this size, as .fish-name. */
function nameFont(size: number): string {
    return `${NAME.weight} ${size}px ${NAME.family}`;
}

/** How wide this text is in this font, in pixels, measured on a canvas: no layout read, and the fallback font's width
 * if the font has not loaded. Undefined without a canvas. */
let measuring: CanvasRenderingContext2D | null | undefined;
function textWidth(font: string, text: string): number | undefined {
    measuring ??= document.createElement('canvas').getContext('2d');
    if (!measuring) return undefined;
    measuring.font = font;
    return measuring.measureText(text).width;
}

/** How wide a character of the mono font is, per pixel of font size: measured on a canvas, so a fish's width needs no
 * layout read. Measured at each fit, so it follows IBM Plex Mono come in after the first, or the fallback font if it
 * failed to load. */
function measureAdvance(): number {
    return (textWidth(MEASURED_FONT, 'x'.repeat(10)) ?? 600) / 1000;
}

/** How wide characters this many and this size are drawn, in pixels. */
function charactersWidth(count: number, size: number): number {
    return count * size * measureAdvance();
}

/** Whether a fish swims with its name under it, for everyone who sees it: the visitor's own, and the owner's. */
export function isNamed({ own, fish }: Pick<Member, 'own' | 'fish'>): boolean {
    return own || isOwners(fish);
}

/** How wide the name under a fish is on this screen, in pixels, its tag with it on the owner's: at a phone's size on a
 * phone either way up, as src/styles/tank/motion-and-phone.css sets it. */
export function nameWidth(fish: Fish): number {
    const size = NAME.size[device()];
    // The letter spacing is the name's own at any size: a length once inherited
    const wide = (text: string, share = 1) =>
        (textWidth(nameFont(size * share), text) ?? 0) + Array.from(text).length * size * NAME.spacing;
    const name = wide(fish.name);
    const [tag] = ownersTag(fish);
    return tag ? name + wide(tag, TAG.size) + size * TAG.size * (TAG.gap + 2 * TAG.padding) : name;
}

/** How far a name this wide, starting `left` pixels into a tank `room` pixels wide, moves along to stay inside it: to
 * the right at the left side, to the left at the right side, not at all in between; never further than it overhangs
 * its fish on each side (`overhang`), so the name of a fish still past a wall reaches no further past it than its
 * overhang twice (nameOverhang). */
export function nameShift(left: number, width: number, room: number, overhang: number): number {
    const shift = left < NAME_MARGIN ? NAME_MARGIN - left : Math.min(0, room - NAME_MARGIN - (left + width));
    return clamp(shift, -overhang, overhang);
}

/** A fish's font size on this screen, on its plane: its height too (line-height 1). */
export function fishSize(depth: Depth): number {
    return FISH_SIZE[screen()][depth];
}

/** How wide a fish's characters are drawn on this screen, on its plane, in pixels. */
export function lineWidth(fish: Look, depth: Depth): number {
    return charactersWidth(lengthOf(fish), fishSize(depth));
}

/** How much wider than a fish the name under it is on this screen, on its plane, in pixels, 0 for one that swims
 * without: how much further out a fish past a wall must be for its name to stay out of sight with it (nameShift). */
export function nameOverhang(member: Pick<Member, 'fish' | 'depth' | 'own'>): number {
    const { fish, depth } = member;
    return isNamed(member) ? Math.max(nameWidth(fish) - lineWidth(fish, depth), 0) : 0;
}
