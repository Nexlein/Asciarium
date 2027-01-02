// A fish's line (line.ts) in the page: a span per run of one colour, plain, or with a span per character, so it bends
// with its body's wave at twelve places a beat (docs/adr/0026-the-fish-swim-in-twelve-places-a-beat.md); and its glow.
// For the tank, the maker, the card and the rows of the list.
import type { FishSegment } from '../../../../shared/fish.ts';
import { isOwners } from '../../../../shared/owner.ts';
import { PLAIN_SWIM } from '../../world/personality.ts';
import type { Body } from '../../world/personality.ts';
import { clamp } from '../../world/geometry.ts';
import { glyphElement } from './glyph-element.ts';
import { inColour, tint } from '../../colours/hues.ts';
import { headOf, lengthOf, lineOf, textOf } from './line.ts';
import type { Look } from './line.ts';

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
export const placeFromHead = (at: number, count: number, facing: 'right' | 'left') =>
    facing === 'right' ? count - 1 - at : at;

/** How the character at `at` of a swimming fish's `count` moves in its body's wave (.fish-glyph in
 * src/styles/tank/creatures.css): its share of the wave's sway, from the body's `head` at the head to 1 at the tail,
 * and how far behind the head it beats, in radians, a wave every `span` characters. A head of several characters
 * (`head`) moves in one piece, as the last of them. */
export function waveOf(
    at: number,
    count: number,
    facing: 'right' | 'left',
    body: Body,
    head: number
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
 * (.bone-drawing in src/styles/tank/king.css); a head of several characters, in one piece, bends nowhere. */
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
 * its body's wave; `line`, which is to hold them, takes the wave's sway and lean. The parts of a drawn skeleton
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
            if (bends && glyph.bone?.kind === 'drawing')
                element.style.setProperty('--slope', bendOf(at, count, facing, body, head).toFixed(3));
            part.append(element);
            at += 1;
        }
        return part;
    });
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

/** Gives an element its fish's body colour to glow in: tinted with its hue (hues.ts), or .glow-ink for the text
 * colour; .glow-gold for the owner's. */
export function glowLike(element: HTMLElement, fish: Look): void {
    const { body } = fish.colours;
    const owners = isOwners(fish);
    element.classList.toggle('glow-gold', owners);
    element.classList.toggle('glow-ink', body === 'ink' && !owners);
    if (body !== 'ink') tint(element, body);
}
