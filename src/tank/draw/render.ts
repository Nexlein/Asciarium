// The world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per thing that moves, built once with
// textContent, moved by its transform; a glyph is written only when it changes. A near or middle fish's characters
// also bend with its body's wave, at twelve places a beat (docs/adr/0026-the-fish-swim-in-twelve-places-a-beat.md).
// Widths are measured on a canvas: the page's layout is read only on a visitor's action (nameBox, nearest). A fish's
// line and glow are written here for its card and its row in the list too (paint, glowLike).
import type { Fish, FishSegment } from '../../../shared/fish.ts';
import { isOwners, ownersTag } from '../../../shared/owner.ts';
import { OVERHANG } from '../bounds.ts';
import type { Member } from '../world/cast.ts';
import { GLYPHS, MONO } from '../world/glyphs.ts';
import { glyphElement, writeGlyph } from './glyph-element.ts';
import { inColour, tint } from './hues.ts';
import { crownOf } from './king.ts';
import { headOf, lengthOf, lineOf, textOf } from './line.ts';
import type { Glyph, Look } from './line.ts';
import { LAUNCH } from '../world/launch.ts';
import { PLAIN_SWIM } from '../world/personality.ts';
import type { Body } from '../world/personality.ts';
import * as motifs from '../pixel-art/motifs.ts';
import { motifArt } from '../pixel-art/svg.ts';
import type { FishDrawer } from '../world/school.ts';
import { device, screen } from '../screen.ts';
import { clamp, mouthOpen } from '../world/sim.ts';
import type { Bubble, Crumb, Depth, Swimmer } from '../world/sim.ts';
import { poseOf } from '../world/turns.ts';
import type { Turn } from '../world/turns.ts';

/** A fish's font size on each plane, far to near, in pixels: on a wide screen, on a phone (14 at least there, as
 * docs/adr/0010-accessibility-and-motion.md asks). */
const FISH_SIZE = { wide: [14, 18, 23], phone: [14, 16, 19] } as const;

/** The fish's weight and font, as .fish in src/styles/tank/creatures.css, at 100 px. */
export const FISH_WEIGHT = 500;
const MEASURED_FONT = `${FISH_WEIGHT} 100px ${MONO}`;

/** The name under a fish, as .fish-own in src/styles/tank/creatures.css: its family (--font-sans in tokens.css), its
 * weight, its size in pixels on a wide screen and on a phone, and its letter spacing, in ems. */
export const NAME = {
    family: '"Schibsted Grotesk Variable", system-ui, sans-serif',
    weight: 600,
    size: { wide: 12, phone: 14 },
    spacing: 0.01
} as const;
/** The tag after the owner's name, as .fish-owner in src/styles/tank/king.css, in em of the name: how far from it it
 * stands, and its padding on each side. */
export const TAG = { gap: 0.4, padding: 0.5 } as const;
/** How far the name keeps from the tank's sides, in pixels: more than its plane drifts with the mouse (parallax.ts). */
const NAME_MARGIN = 8;

/** The name's font at this size, as .fish-own. */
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
function isNamed({ own, fish }: Pick<Member, 'own' | 'fish'>): boolean {
    return own || isOwners(fish);
}

/** How wide the name under a fish is on this screen, in pixels, its tag with it on the owner's: at a phone's size on a
 * phone either way up, as src/styles/tank/motion-and-phone.css sets it. */
function nameWidth(fish: Fish): number {
    const size = NAME.size[device()];
    const wide = (text: string) =>
        (textWidth(nameFont(size), text) ?? 0) + Array.from(text).length * size * NAME.spacing;
    const name = wide(fish.name);
    const [tag] = ownersTag(fish);
    return tag ? name + wide(tag) + size * (TAG.gap + 2 * TAG.padding) : name;
}

/** How far a name this wide, starting `left` pixels into a tank `room` pixels wide, moves along to stay inside it: to
 * the right at the left side, to the left at the right side, not at all in between; never further than it overhangs
 * its fish on each side (`overhang`), so the name of a fish still past a wall reaches no further past it than its
 * overhang twice (nameOverhang). */
export function nameShift(left: number, width: number, room: number, overhang: number): number {
    const shift = left < NAME_MARGIN ? NAME_MARGIN - left : Math.min(0, room - NAME_MARGIN - (left + width));
    return clamp(shift, -overhang, overhang);
}

/** Places an element at a point of the tank, in a plane, turned `degrees` about its middle (clockwise above 0). */
function place(element: HTMLElement, x: number, y: number, degrees = 0): void {
    const turned = Math.abs(degrees) < 0.05 ? '' : ` rotate(${degrees.toFixed(1)}deg)`;
    element.style.transform = `translate(${(x + OVERHANG).toFixed(1)}px, ${(y + OVERHANG).toFixed(1)}px)${turned}`;
}

/** A bubble's look in pixels: a rim as wide as its character is round (GLYPHS.round, two characters a pixel more, up
 * to a most, src/tank/pixel-art/motifs.ts), or sparks once it pops (docs/adr/0032-ascii-and-pixel-art-mixed.md). */
function bubbleMotif(glyph: string): SVGSVGElement {
    const size = GLYPHS.round.indexOf(glyph);
    return motifArt(size < 0 ? motifs.pop(Math.random) : motifs.bubble(Math.floor(size / 2)));
}

/** Draws things of the world that come and go into `plane`, by id: a span for each new one (`make`), brought up to
 * date (`update`) and moved to its point each frame, gone with its thing. */
function keyedDrawer<Thing extends { id: number; x: number; y: number }, Shown extends { element: HTMLElement }>(
    plane: HTMLElement,
    make: (thing: Thing) => Shown,
    update: (drawn: Shown, thing: Thing) => void
): (things: readonly Thing[]) => void {
    const shown = new Map<number, Shown>();
    return (things) => {
        const live = new Set<number>();
        for (const thing of things) {
            live.add(thing.id);
            let drawn = shown.get(thing.id);
            if (!drawn) {
                drawn = make(thing);
                plane.append(drawn.element);
                shown.set(thing.id, drawn);
            }
            update(drawn, thing);
            place(drawn.element, thing.x, thing.y);
        }
        for (const [id, { element }] of shown) {
            if (live.has(id)) continue;
            element.remove();
            shown.delete(id);
        }
    };
}

/** Draws the world's bubbles into `plane`: a span for each, its halo as wide as the bubble's own, its character or
 * motif written as it changes. Each draws whether it shows in characters or in pixels, by the visit's share of
 * pixels. */
export function bubbleDrawer(plane: HTMLElement, pixelShare: number): (bubbles: readonly Bubble[]) => void {
    return keyedDrawer<Bubble, { element: HTMLElement; glyph: string; pixels: boolean }>(
        plane,
        (bubble) => {
            const element = document.createElement('span');
            element.className = 'bubble';
            element.classList.toggle('bubble-marked', bubble.marked);
            element.classList.toggle('bubble-gold', bubble.gold);
            element.style.setProperty('--glow', bubble.glow.toFixed(2));
            return { element, glyph: '', pixels: Math.random() < pixelShare };
        },
        (drawn, bubble) => {
            if (drawn.glyph === bubble.glyph) return;
            if (drawn.pixels) drawn.element.replaceChildren(bubbleMotif(bubble.glyph));
            else drawn.element.textContent = bubble.glyph;
            drawn.glyph = bubble.glyph;
        }
    );
}

/** Draws the world's crumbs into `plane` (docs/adr/0038-feeding-the-fish.md): a span for each, its middle on the
 * crumb's point, faded as it fades on the sand. Each draws whether it shows in characters, as big as its crumb, or in
 * pixels, by the visit's share of pixels. */
export function crumbDrawer(plane: HTMLElement, pixelShare: number): (crumbs: readonly Crumb[]) => void {
    return keyedDrawer<Crumb, { element: HTMLElement; opacity: number }>(
        plane,
        (crumb) => {
            const element = document.createElement('span');
            element.className = 'crumb';
            if (Math.random() < pixelShare) element.replaceChildren(motifArt(motifs.crumb(Math.random)));
            else {
                element.textContent = crumb.glyph;
                element.style.setProperty('--size', crumb.size.toFixed(2));
            }
            return { element, opacity: 1 };
        },
        (drawn, crumb) => {
            if (drawn.opacity === crumb.opacity) return;
            drawn.element.style.opacity = crumb.opacity.toFixed(2);
            drawn.opacity = crumb.opacity;
        }
    );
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

/** A span for a run of one colour of a fish's line, tinted with its hue (hues.ts). */
function partIn(colour: FishSegment['colour']): HTMLElement {
    const part = document.createElement('span');
    inColour(part, colour);
    return part;
}

/** Writes the fish's line facing its way: one span per run of one colour. Its parts are enough: a fish being made has
 * no number yet. */
export function paint(line: HTMLElement, fish: Look, facing: 'right' | 'left'): void {
    line.replaceChildren(
        ...lineOf(fish, facing).map(({ glyphs, colour }) => {
            const part = partIn(colour);
            if (glyphs.some(({ bone }) => bone)) part.append(...glyphs.map(glyphElement));
            else part.textContent = textOf(glyphs);
            return part;
        })
    );
}

/** How many characters from the head the one at `at` of a line of `count` is. */
const placeFromHead = (at: number, count: number, facing: 'right' | 'left') =>
    facing === 'right' ? count - 1 - at : at;

/** How the character at `at` of a swimming fish's `count` moves in its body's wave (.fish-glyph in
 * src/styles/tank/creatures.css): its share of the wave's sway, from the body's `head` at the head to 1 at the tail,
 * and how far behind the head it beats, in radians, a wave every `span` characters. A head of several characters
 * (`head`) moves in one piece, as the last of them. */
export function waveOf(
    at: number,
    count: number,
    facing: 'right' | 'left',
    body: Body = PLAIN_SWIM.body,
    head = 1
): { reach: number; lag: number } {
    const fromHead = Math.max(placeFromHead(at, count, facing), head - 1);
    const share = count > 1 ? fromHead / (count - 1) : 0;
    return { reach: body.head + (1 - body.head) * share ** body.growth, lag: (fromHead * 2 * Math.PI) / body.span };
}

/** A character's advance in the mono font, in em (IBM Plex Mono's, its fallbacks' about as wide). A wave leans a
 * character at most `most` degrees, a fish of `full` characters or more as far as its wave's slope, a shorter one
 * less: on a few characters, leaning reads as italics. */
const LEAN = { advance: 0.6, most: 15, full: 10 } as const;

/** How steep a body's wave is at its steepest, at the tail: its sway over a wave's length. */
const slopeOf = ({ sway, span }: Body): number => (sway * 2 * Math.PI) / span / LEAN.advance;

/** How steep the part of a drawing at `at` of a line of `count` bends with its body's wave, at the wave's steepest
 * (.bone-pixels in src/styles/tank/king.css); a head of several characters, in one piece, bends nowhere. */
export function bendOf(at: number, count: number, facing: 'right' | 'left', body: Body, head: number): number {
    return placeFromHead(at, count, facing) < head ? 0 : slopeOf(body) * waveOf(at, count, facing, body, head).reach;
}

/** How far the tail's character of a fish of `count` leans with its body's wave, at the wave's steepest, in degrees:
 * as its slope, its sway over a wave's length. Facing left, the other way. */
export function leanOf(body: Body, count: number, facing: 'right' | 'left'): number {
    const lean = Math.min((Math.atan(slopeOf(body)) * 180) / Math.PI, LEAN.most) * Math.min(count / LEAN.full, 1);
    return facing === 'right' ? lean : -lean;
}

/** A swimming fish's runs of one colour (line.ts), a span each, with a span per character, each with its place in
 * its body's wave; `line`, which is to hold them, takes the wave's sway and lean. The parts of a skeleton in pixels
 * bend with it, if the line `bends`. The maker puts each run in a control of its own (maker-stage.ts). */
export function swimmingSegments(
    line: HTMLElement,
    fish: Look,
    facing: 'right' | 'left',
    body: Body = PLAIN_SWIM.body,
    bends = true
): HTMLElement[] {
    const count = lengthOf(fish);
    const head = headOf(fish);
    line.style.setProperty('--sway', `${body.sway.toFixed(3)}em`);
    line.style.setProperty('--lean', `${leanOf(body, count, facing).toFixed(2)}deg`);
    let at = 0;
    return lineOf(fish, facing).map(({ glyphs, colour }) => {
        const part = partIn(colour);
        for (const glyph of glyphs) {
            const element = glyphElement(glyph);
            const { reach, lag } = waveOf(at, count, facing, body, head);
            element.style.setProperty('--reach', reach.toFixed(3));
            element.style.setProperty('--lag', lag.toFixed(3));
            if (bends && glyph.bone?.kind === 'pixels')
                element.style.setProperty('--slope', bendOf(at, count, facing, body, head).toFixed(3));
            part.append(element);
            at += 1;
        }
        return part;
    });
}

/** Writes a swimming fish's line, as paint, with a span per character, each with its place in its body's wave. */
function paintSwimming(line: HTMLElement, fish: Look, facing: 'right' | 'left', body: Body, bends: boolean): void {
    line.replaceChildren(...swimmingSegments(line, fish, facing, body, bends));
}

/** How many places a beat of the wave is drawn at: a line bent anew is painted again, so it bends at each place,
 * not at each frame. A wave of about a pixel shows no steps. */
const BEAT_PLACES = 12;

/** Where a swimming fish's body's wave is drawn, its `beat` (radians, world/sim/swim.ts) taken back to the last of its
 * places in the beat: radians from 0 to a full beat. */
export function beatPlace(beat: number): number {
    const step = (2 * Math.PI) / BEAT_PLACES;
    return (Math.floor(beat / step) % BEAT_PLACES) * step;
}

/** How much of its sway a fish's body waves: `rest` of it at rest, `gain` more for each time its cruise it swims, kept
 * within `bounds`. */
const SWING = { rest: 0.3, gain: 0.7, bounds: [0.3, 1.3] } as const;

/** How much of its sway a fish's body waves at this pace: a gentle wave at rest and as it glides, more as it darts,
 * in steps of a tenth (`swimAt`). */
export function swingOf(pace: number): number {
    return Math.round(clamp(SWING.rest + SWING.gain * pace, ...SWING.bounds) * 10) / 10;
}

/** Bends a swimming fish's line where its body's wave is drawn (beatPlace), each character following (.fish-glyph
 * in src/styles/tank/creatures.css), as far as it swims now (`swingOf` its pace): written as the wave moves to its next
 * place only, so the swing paints the line no more often than the wave does. */
export function swimAt(line: HTMLElement, beat: number, pace: number): void {
    const bend = beatPlace(beat).toFixed(3);
    if (line.style.getPropertyValue('--beat') === bend) return;
    line.style.setProperty('--beat', bend);
    line.style.setProperty('--swing', swingOf(pace).toFixed(1));
}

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
        const pose = poseOf(turn, facing === 'right' ? turn.count - 1 - at : at, seconds);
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
function turnAt(glyphs: readonly HTMLElement[], looks: readonly GlyphLook[], before: readonly GlyphLook[]): void {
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

/** Gives an element its fish's body colour to glow in: tinted with its hue (hues.ts), or .glow-ink for the text
 * colour; .glow-gold for the owner's. */
export function glowLike(element: HTMLElement, fish: Look): void {
    const { body } = fish.colours;
    const owners = isOwners(fish);
    element.classList.toggle('glow-gold', owners);
    element.classList.toggle('glow-ink', body === 'ink' && !owners);
    if (body !== 'ink') tint(element, body);
}

interface Drawn {
    element: HTMLElement;
    line: HTMLElement;
    name: HTMLElement | undefined;
    member: Member;
    /** Whether its line bends with its body's wave: not a far fish's, where a wave of about a pixel would not show
     * through the blur, and would paint it again all the same */
    swims: boolean;
    /** The way its line was last written, none before the first draw. */
    facing: 'right' | 'left' | undefined;
    /** The turn it is drawn in, with its characters' spans and how they were last drawn, `seconds` into it; none as it
     * cruises. */
    turning:
        | { turn: Turn; characters: TurnCharacters; glyphs: HTMLElement[]; looks: GlyphLook[]; seconds: number }
        | undefined;
    /** Whether its mouth is drawn open, on a crumb: the other way's character (docs/adr/0038-feeding-the-fish.md). */
    open: boolean;
    opacity: number;
    /** The widths of its line and of the name under it, if it swims with one, and how far the name was last moved
     * along to stay in the tank, in pixels. */
    widths: { line: number; name: number };
    shift: number;
}

/** Where the name under a fish sits, in pixels from the fish's left and top. */
export interface NameBox {
    left: number;
    width: number;
    bottom: number;
}

/** The fish as the page shows them, for the pointer and the card. */
export interface ShownFish extends FishDrawer {
    /** The cast member this element draws, itself or one of its parts, if any. */
    find(target: EventTarget | null): Member | undefined;
    /** The fish whose characters are nearest this point of the window, within `reach` pixels, of those `eligible`;
     * none fading in or out. Reads the page: on a visitor's action only. */
    nearest(x: number, y: number, reach: number, eligible: (member: Member) => boolean): Member | undefined;
    /** Lights the held fish up, and no other (none for undefined). */
    highlight(id: string | undefined): void;
    /** Where the name under this fish sits, if it swims with one, moved along by a wall, read from the page: on a
     * visitor's action only. */
    nameBox(id: string): NameBox | undefined;
    /** The tank's width, as laid out: the name under a fish stays inside it. */
    resize(width: number): void;
    /** The name under this fish fades in: the visitor's, come into the water where the maker's preview swam to
     * (launch.ts). */
    showName(id: string): void;
    /** Every name fading in shows whole at once: for a tank held still meanwhile. */
    land(): void;
}

/** The name under a fish, and the tag after it on the owner's. */
function nameUnder(fish: Fish): HTMLElement {
    const name = document.createElement('span');
    name.className = 'fish-own';
    name.textContent = fish.name;
    const [word] = ownersTag(fish);
    if (word) {
        const tag = document.createElement('span');
        tag.textContent = word;
        name.classList.add('fish-owner');
        name.append(tag);
    }
    return name;
}

/** Draws the cast into the planes, far, middle and near: a span per fish, its name under it if it is the visitor's own
 * or the owner's. */
export function fishDrawer(planes: readonly [HTMLElement, HTMLElement, HTMLElement]): ShownFish {
    const shown = new Map<string, Drawn>();
    let held: HTMLElement | undefined;
    let room = Infinity;
    // Sets the fish's font size for this screen, and returns its size; measures the name under it, if any
    const fit = (drawn: Drawn) => {
        const { member, element, name } = drawn;
        const size = fishSize(member.depth);
        const count = lengthOf(member.fish);
        element.style.fontSize = `${size}px`;
        drawn.widths = { line: charactersWidth(count, size), name: name ? nameWidth(member.fish) : 0 };
        return { width: drawn.widths.line, height: size, count, head: headOf(member.fish) };
    };
    return {
        add(member) {
            const element = document.createElement('span');
            element.className = 'fish';
            // Its characters and its own name: a browser's translation of the page leaves them as they are
            element.translate = false;
            const line = document.createElement('span');
            line.className = 'fish-line';
            element.append(line);
            const name = isNamed(member) ? nameUnder(member.fish) : undefined;
            if (name) {
                element.classList.add('fish-named');
                element.append(name);
            }
            planes[member.depth].append(element);
            const drawn: Drawn = {
                element,
                line,
                name,
                member,
                swims: member.depth > 0,
                facing: undefined,
                turning: undefined,
                open: false,
                opacity: 1,
                widths: { line: 0, name: 0 },
                shift: 0
            };
            shown.set(member.fish.id, drawn);
            return fit(drawn);
        },
        remove(id) {
            shown.get(id)?.element.remove();
            shown.delete(id);
        },
        refit(id) {
            const drawn = shown.get(id);
            return drawn ? fit(drawn) : { width: 0, height: 0, count: 0, head: 1 };
        },
        find(target) {
            const element = target instanceof Element ? target.closest('.fish') : null;
            if (!element) return undefined;
            for (const drawn of shown.values()) if (drawn.element === element) return drawn.member;
            return undefined;
        },
        nearest(x, y, reach, eligible) {
            let found: Member | undefined;
            let best = reach;
            for (const { line, member, opacity } of shown.values()) {
                if (opacity < 1 || !eligible(member)) continue;
                const box = line.getBoundingClientRect();
                const away = Math.hypot(
                    Math.max(box.left - x, 0, x - box.right),
                    Math.max(box.top - y, 0, y - box.bottom)
                );
                if (away > best) continue;
                found = member;
                best = away;
            }
            return found;
        },
        highlight(id) {
            held?.classList.remove('fish-held');
            const drawn = id === undefined ? undefined : shown.get(id);
            held = drawn?.element;
            if (!drawn) return;
            glowLike(drawn.element, drawn.member.fish);
            drawn.element.classList.add('fish-held');
        },
        nameBox(id) {
            const drawn = shown.get(id);
            const name = drawn?.name;
            if (!drawn || !name) return undefined;
            const width = name.offsetWidth;
            return {
                left: (drawn.widths.line - width) / 2 + drawn.shift,
                width,
                bottom: name.offsetTop + name.offsetHeight
            };
        },
        draw(fish: readonly Swimmer[], opacity) {
            for (const swimmer of fish) {
                const drawn = shown.get(swimmer.id);
                if (!drawn) continue;
                const { turn, facing } = swimmer;
                // Written again as it turns round, or ends a turn: a far fish too has a span per character as it turns
                if (drawn.facing !== facing || drawn.turning?.turn !== turn) {
                    const { body } = swimmer.personality.swim;
                    // A scramble draws each place's part anew, of another place and facing either way: none bends then
                    if (drawn.swims || turn)
                        paintSwimming(drawn.line, drawn.member.fish, facing, body, turn?.style !== 'scramble');
                    else paint(drawn.line, drawn.member.fish, facing);
                    drawn.element.classList.toggle('fish-turning', turn !== undefined);
                    drawn.facing = facing;
                    drawn.line.classList.remove('fish-gulping');
                    drawn.open = false;
                    drawn.turning = turn && {
                        turn,
                        characters: turnCharacters(drawn.member.fish, facing),
                        glyphs: [...drawn.line.querySelectorAll('.fish-glyph')].filter(
                            (glyph) => glyph instanceof HTMLElement
                        ),
                        looks: [],
                        seconds: -1
                    };
                }
                if (drawn.swims) swimAt(drawn.line, swimmer.beat, swimmer.pace);
                // Its mouth, the head's last character, opens on a crumb and shuts: the other way's character a moment
                const open = drawn.swims && !turn && mouthOpen(swimmer.eating.gulp);
                if (open !== drawn.open) {
                    const glyphs = drawn.line.querySelectorAll('.fish-glyph');
                    const mouth = facing === 'right' ? glyphs[glyphs.length - 1] : glyphs[0];
                    // Its character alone, before the bone it may carry: a skeleton in pixels drops its jaw
                    const text = mouth?.firstChild;
                    if (text) text.nodeValue = text.nodeValue === '>' ? '<' : '>';
                    drawn.line.classList.toggle('fish-gulping', open);
                    drawn.open = open;
                }
                // Drawn again only as the turn goes on: a held fish's waits
                if (drawn.turning && drawn.turning.seconds !== swimmer.turning) {
                    const looks = turnLooks(drawn.turning.characters, facing, drawn.turning.turn, swimmer.turning);
                    turnAt(drawn.turning.glyphs, looks, drawn.turning.looks);
                    drawn.turning.looks = looks;
                    drawn.turning.seconds = swimmer.turning;
                }
                const seen = opacity(swimmer.id);
                if (seen !== drawn.opacity) {
                    drawn.element.style.opacity = seen === 1 ? '' : seen.toFixed(2);
                    // A fish fading in or out cannot be looked at: half there, it would soon be gone
                    drawn.element.classList.toggle('fish-fading', seen < 1);
                    drawn.opacity = seen;
                }
                // Nose up as it climbs: turned the other way round facing left
                place(drawn.element, swimmer.x, swimmer.y, swimmer.facing === 'right' ? -swimmer.pitch : swimmer.pitch);
                if (!drawn.name) continue;
                // Centred under its fish, the name moves along by a wall so it stays in the tank, as far as it
                // overhangs its fish; written on a change
                const { widths } = drawn;
                const overhang = Math.max((widths.name - widths.line) / 2, 0);
                const left = swimmer.x + (widths.line - widths.name) / 2;
                const shift = Math.round(nameShift(left, widths.name, room, overhang));
                if (shift === drawn.shift) continue;
                drawn.name.style.setProperty('--name-shift', `${shift}px`);
                drawn.shift = shift;
            }
        },
        resize(width) {
            room = width;
        },
        showName(id) {
            shown.get(id)?.name?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LAUNCH.name * 1000 });
        },
        land() {
            for (const { name } of shown.values()) for (const fade of name?.getAnimations() ?? []) fade.finish();
        }
    };
}
