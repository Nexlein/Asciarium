// The world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per thing that moves, built once with
// textContent, moved by its transform; a glyph is written only when it changes. A near or middle fish's characters
// also bend with its body's wave, at twelve places a beat (docs/adr/0026-the-fish-swim-in-twelve-places-a-beat.md). Widths are measured on a canvas:
// the page's layout is read only on a visitor's action (nameBox, nearest). A fish's line and glow are written here for
// its card and its row in the list too (paint, glowLike).
import { drawFish, fishSegments } from '../../shared/fish.ts';
import type { FishParts, FishSegment } from '../../shared/fish.ts';
import type { Member } from './cast.ts';
import { GLYPHS } from './glyphs.ts';
import { tint } from './hues.ts';
import { LAUNCH, launchPath } from './launch.ts';
import type { Offset } from './launch.ts';
import { PLAIN_SWIM } from './personality.ts';
import type { Body } from './personality.ts';
import * as motifs from './pixel-art/motifs.ts';
import { motifArt } from './pixel-art/svg.ts';
import type { FishDrawer } from './school.ts';
import { screen } from './screen.ts';
import { clamp } from './sim.ts';
import type { Bubble, Depth, Swimmer } from './sim.ts';
import { poseOf } from './turns.ts';
import type { Turn } from './turns.ts';

/** How far a plane overhangs the tank on each side (.plane in src/styles/tank.css): world points sit this far in. */
export const OVERHANG = 24;

/** A fish's font size on each plane, far to near, in pixels: on a wide screen, on a phone (14 at least there, as
 * docs/adr/0010-accessibility-and-motion.md asks). */
const FISH_SIZE = { wide: [14, 18, 23], phone: [14, 16, 19] } as const;

/** The page's monospace with its fallbacks, as --font-mono in src/styles/tokens.css: the fish's, and the light's. */
export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

/** The fish's font, as .fish in src/styles/tank.css, at 100 px. */
const MEASURED_FONT = `500 100px ${MONO}`;

/** The name under the visitor's own fish, as .fish-own in src/styles/tank.css: its family (--font-sans in tokens.css),
 * its weight, its size in pixels on a wide screen and on a phone, and its letter spacing, in ems. */
export const NAME = {
    family: '"Schibsted Grotesk Variable", system-ui, sans-serif',
    weight: 600,
    size: { wide: 12, phone: 14 },
    spacing: 0.01
} as const;
/** How far the name keeps from the tank's sides, in pixels: more than its plane drifts with the mouse (tank.ts). */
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

/** How wide the name under the visitor's own fish is on this screen, in pixels. */
function nameWidth(name: string): number {
    const size = NAME.size[screen()];
    return (textWidth(nameFont(size), name) ?? 0) + Array.from(name).length * size * NAME.spacing;
}

/** How far a name this wide, starting `left` pixels into a tank `room` pixels wide, moves along to stay inside it: to
 * the right at the left side, to the left at the right side, not at all in between. */
export function nameShift(left: number, width: number, room: number): number {
    if (left < NAME_MARGIN) return NAME_MARGIN - left;
    return Math.min(0, room - NAME_MARGIN - (left + width));
}

/** Keyframes the launch's way is drawn in, a tenth of a second apart: the frames between run straight. */
const LAUNCH_FRAMES = Math.round(LAUNCH.swim * 10);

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

/** Draws the world's bubbles into `plane`: a span for each new one, its halo as wide as the bubble's own, gone with
 * its bubble. Each draws whether it shows in characters or in pixels, by the visit's share of pixels. */
export function bubbleDrawer(plane: HTMLElement, pixelShare: number): (bubbles: readonly Bubble[]) => void {
    const shown = new Map<number, { element: HTMLElement; glyph: string; pixels: boolean }>();
    return (bubbles) => {
        const live = new Set<number>();
        for (const bubble of bubbles) {
            live.add(bubble.id);
            let drawn = shown.get(bubble.id);
            if (!drawn) {
                const element = document.createElement('span');
                element.className = bubble.marked ? 'bubble bubble-marked' : 'bubble';
                element.style.setProperty('--glow', bubble.glow.toFixed(2));
                plane.append(element);
                drawn = { element, glyph: '', pixels: Math.random() < pixelShare };
                shown.set(bubble.id, drawn);
            }
            if (drawn.glyph !== bubble.glyph) {
                if (drawn.pixels) drawn.element.replaceChildren(bubbleMotif(bubble.glyph));
                else drawn.element.textContent = bubble.glyph;
                drawn.glyph = bubble.glyph;
            }
            place(drawn.element, bubble.x, bubble.y);
        }
        for (const [id, { element }] of shown) {
            if (live.has(id)) continue;
            element.remove();
            shown.delete(id);
        }
    };
}

/** A fish's font size on this screen, on its plane: its height too (line-height 1). */
function fishSize(depth: Depth): number {
    return FISH_SIZE[screen()][depth];
}

/** A span for a run of one colour of a fish's line, tinted with its hue (hues.ts). */
function partIn(colour: FishSegment['colour']): HTMLElement {
    const part = document.createElement('span');
    part.className = colour === 'ink' ? 'fish-part fish-ink' : 'fish-part';
    if (colour !== 'ink') tint(part, colour);
    return part;
}

/** Writes the fish's line facing its way: one span per run of one colour. Its parts are enough: a fish being made has
 * no number yet. */
export function paint(line: HTMLElement, fish: FishParts, facing: 'right' | 'left'): void {
    line.replaceChildren(
        ...fishSegments(fish, facing).map(({ text, colour }) => {
            const part = partIn(colour);
            part.textContent = text;
            return part;
        })
    );
}

/** How the character at `at` of a swimming fish's `count` moves in its body's wave (.fish-glyph in
 * src/styles/tank.css): its share of the wave's sway, from the body's `head` at the head to 1 at the tail, and how
 * far behind the head it beats, in radians, a wave every `span` characters. */
export function waveOf(
    at: number,
    count: number,
    facing: 'right' | 'left',
    body: Body = PLAIN_SWIM.body
): { reach: number; lag: number } {
    const fromHead = facing === 'right' ? count - 1 - at : at;
    const share = count > 1 ? fromHead / (count - 1) : 0;
    return { reach: body.head + (1 - body.head) * share ** body.growth, lag: (fromHead * 2 * Math.PI) / body.span };
}

/** A character's advance in the mono font, in em (IBM Plex Mono's, its fallbacks' about as wide). A wave leans a
 * character at most `most` degrees, a fish of `full` characters or more as far as its wave's slope, a shorter one
 * less: on a few characters, leaning reads as italics. */
const LEAN = { advance: 0.6, most: 15, full: 10 } as const;

/** How far the tail's character of a fish of `count` leans with its body's wave, at the wave's steepest, in degrees:
 * as its slope, its sway over a wave's length. Facing left, the other way. */
export function leanOf(body: Body, count: number, facing: 'right' | 'left'): number {
    const slope = (body.sway * 2 * Math.PI) / body.span / LEAN.advance;
    const lean = Math.min((Math.atan(slope) * 180) / Math.PI, LEAN.most) * Math.min(count / LEAN.full, 1);
    return facing === 'right' ? lean : -lean;
}

/** A swimming fish's runs of one colour (fishSegments), a span each, with a span per character, each with its place in
 * its body's wave; `line`, which is to hold them, takes the wave's sway and lean. The maker puts each run in a control
 * of its own (maker-stage.ts). */
export function swimmingSegments(
    line: HTMLElement,
    fish: FishParts,
    facing: 'right' | 'left',
    body: Body = PLAIN_SWIM.body
): HTMLElement[] {
    const segments = fishSegments(fish, facing);
    const count = segments.reduce((sum, { text }) => sum + Array.from(text).length, 0);
    line.style.setProperty('--sway', `${body.sway.toFixed(3)}em`);
    line.style.setProperty('--lean', `${leanOf(body, count, facing).toFixed(2)}deg`);
    let at = 0;
    return segments.map(({ text, colour }) => {
        const part = partIn(colour);
        for (const character of text) {
            const glyph = document.createElement('span');
            glyph.className = 'fish-glyph';
            glyph.textContent = character;
            const { reach, lag } = waveOf(at, count, facing, body);
            glyph.style.setProperty('--reach', reach.toFixed(3));
            glyph.style.setProperty('--lag', lag.toFixed(3));
            part.append(glyph);
            at += 1;
        }
        return part;
    });
}

/** Writes a swimming fish's line, as paint, with a span per character, each with its place in its body's wave. */
function paintSwimming(
    line: HTMLElement,
    fish: FishParts,
    facing: 'right' | 'left',
    body: Body = PLAIN_SWIM.body
): void {
    line.replaceChildren(...swimmingSegments(line, fish, facing, body));
}

/** How many places a beat of the wave is drawn at: a line bent anew is painted again, so it bends at each place,
 * not at each frame. A wave of about a pixel shows no steps. */
const BEAT_PLACES = 12;

/** Where a swimming fish's body's wave is drawn, its `beat` (radians, sim.ts) taken back to the last of its places
 * in the beat: radians from 0 to a full beat. */
export function beatPlace(beat: number): number {
    const step = (2 * Math.PI) / BEAT_PLACES;
    return (Math.floor(beat / step) % BEAT_PLACES) * step;
}

/** How much of its sway a fish's body waves at this pace: a gentle wave at rest and as it glides, more as it darts,
 * in steps of a tenth (`swimAt`). */
export function swingOf(pace: number): number {
    return Math.round(clamp(0.3 + 0.7 * pace, 0.3, 1.3) * 10) / 10;
}

/** Bends a swimming fish's line where its body's wave is drawn (beatPlace), each character following (.fish-glyph
 * in src/styles/tank.css), as far as it swims now (`swingOf` its pace): written as the wave moves to its next place
 * only, so the swing paints the line no more often than the wave does. */
export function swimAt(line: HTMLElement, beat: number, pace = 1): void {
    const bend = beatPlace(beat).toFixed(3);
    if (line.style.getPropertyValue('--beat') === bend) return;
    line.style.setProperty('--beat', bend);
    line.style.setProperty('--swing', swingOf(pace).toFixed(1));
}

/** A fish's characters from its head, each with its part's colour: as it faces now, and as it will face round. */
export interface TurnCharacters {
    now: readonly { character: string; colour: FishSegment['colour'] }[];
    turned: readonly { character: string; colour: FishSegment['colour'] }[];
}

export function turnCharacters(fish: FishParts, facing: 'right' | 'left'): TurnCharacters {
    const fromHead = (way: 'right' | 'left') => {
        const line = fishSegments(fish, way).flatMap(({ text, colour }) =>
            Array.from(text, (character) => ({ character, colour }))
        );
        return way === 'right' ? line.toReversed() : line;
    };
    return { now: fromHead(facing), turned: fromHead(facing === 'right' ? 'left' : 'right') };
}

/** A character of a turning fish as drawn: moved from its place in the line (pixels: across the screen, down), scaled,
 * behind the others (-1), level or in front (1), the character shown there in its part's colour, hazed into the water and glowing,
 * each from 0 to 1. */
export interface GlyphLook {
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
    layer: number;
    text: string;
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
        return {
            x: way * pose.dx,
            y: pose.dy,
            scaleX: pose.scaleX,
            scaleY: pose.scaleY,
            layer: Math.sign(Math.round(pose.depth * 4)),
            text: pose.noise ?? shown.character,
            colour: shown.colour,
            haze: Math.round(pose.haze * HAZE_STEPS) / HAZE_STEPS,
            flash: Math.round(pose.flash * FLASH_STEPS) / FLASH_STEPS
        };
    });
}

/** Writes each character of a turning fish's line as `looks` say (.fish-turning in src/styles/tank.css), only what
 * changed since `before`: a character is a part of its own, so it may take another's colour. */
function turnAt(glyphs: readonly HTMLElement[], looks: readonly GlyphLook[], before: readonly GlyphLook[]): void {
    glyphs.forEach((glyph, at) => {
        const look = looks[at];
        const was = before[at];
        if (!look) return;
        const { style } = glyph;
        if (look.x !== was?.x || look.y !== was.y || look.scaleX !== was.scaleX || look.scaleY !== was.scaleY)
            style.transform = `translate(${look.x.toFixed(2)}px, ${look.y.toFixed(2)}px) scale(${look.scaleX.toFixed(3)}, ${look.scaleY.toFixed(3)})`;
        if (look.layer !== was?.layer) style.zIndex = String(look.layer);
        if (look.text !== was?.text) glyph.textContent = look.text;
        if (look.colour !== was?.colour || look.haze !== was?.haze) {
            const hazed = look.haze > 0 ? ' fish-hazed' : '';
            if (look.colour === 'ink') {
                glyph.className = `fish-glyph fish-part fish-ink${hazed}`;
                delete glyph.dataset.hue;
            } else {
                glyph.className = `fish-glyph fish-part${hazed}`;
                tint(glyph, look.colour);
            }
            style.setProperty('--haze', `${(look.haze * 100).toFixed(1)}%`);
        }
        if (look.flash !== was?.flash)
            style.textShadow = look.flash > 0 ? `0 0 ${(0.4 * look.flash).toFixed(3)}em currentColor` : '';
    });
}

/** Gives an element its fish's body colour to glow in: tinted with its hue (hues.ts), or .glow-ink for the text colour. */
export function glowLike(element: HTMLElement, fish: FishParts): void {
    const { body } = fish.colours;
    element.classList.toggle('glow-ink', body === 'ink');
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
    /** The turn its line was last written for, its characters and how each was last drawn; none as it cruises. */
    /** The turn it is drawn in, with its characters' spans and how they were last drawn, `seconds` into it. */
    turning:
        | { turn: Turn; characters: TurnCharacters; glyphs: HTMLElement[]; looks: GlyphLook[]; seconds: number }
        | undefined;
    opacity: number;
    /** The widths of its line and of the name under it (the visitor's own fish), and how far the name was last moved
     * along to stay in the tank, in pixels. */
    widths: { line: number; name: number };
    shift: number;
}

/** Where the name under the visitor's own fish sits, in pixels from the fish's left and top. */
export interface NameBox {
    left: number;
    width: number;
    bottom: number;
}

/** The fish as the page shows them, for the pointer and the card. */
export interface ShownFish extends FishDrawer {
    /** The cast member this element draws, itself or one of its parts, if any. */
    find(target: EventTarget | null): Member | undefined;
    /** The fish whose characters are nearest this point of the window, within `reach` pixels; none fading in or out.
     * Reads the page: on a visitor's action only. */
    nearest(x: number, y: number, reach: number): Member | undefined;
    /** Lights the held fish up, and no other (none for undefined). */
    highlight(id: string | undefined): void;
    /** Where the name under the visitor's own fish sits, moved along by a wall, read from the page: on a visitor's
     * action only. */
    nameBox(id: string): NameBox | undefined;
    /** The tank's width, as laid out: the name under the visitor's own fish stays inside it. */
    resize(width: number): void;
    /** The visitor's fish, just let go from the maker's preview: unseen while the preview gathers itself; once it has
     * (`setOff`, where its characters were, in the window's pixels), its line swims from there to where it swims by
     * then, shrinking to its size (launch.ts), and its name shows once it is there. Reads the page as it sets off. */
    launch(id: string, setOff: Promise<DOMRect>): void;
    /** The visitor's fish let go lands at once, set off or not: for a tank held still meanwhile. */
    land(): void;
}

/** Draws the cast into the planes, far, middle and near: a span per fish, its own fish's name under it. */
export function fishDrawer(planes: readonly [HTMLElement, HTMLElement, HTMLElement]): ShownFish {
    const shown = new Map<string, Drawn>();
    let held: HTMLElement | undefined;
    let room = Infinity;
    // The visitor's fish let go, before it sets off: what keeps it unseen till then, its name too
    let launching: Animation[] | undefined;
    // Sets the fish's font size for this screen, and returns its size; measures the name under it, if any
    const fit = (drawn: Drawn) => {
        const { member, element, name } = drawn;
        const size = fishSize(member.depth);
        const count = Array.from(drawFish(member.fish)).length;
        element.style.fontSize = `${size}px`;
        drawn.widths = { line: count * size * measureAdvance(), name: name ? nameWidth(member.fish.name) : 0 };
        return { width: drawn.widths.line, height: size, count };
    };
    return {
        add(member) {
            const element = document.createElement('span');
            element.className = 'fish';
            const line = document.createElement('span');
            line.className = 'fish-line';
            element.append(line);
            let name: HTMLElement | undefined;
            if (member.own) {
                name = document.createElement('span');
                name.className = 'fish-own';
                name.textContent = member.fish.name;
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
            return drawn ? fit(drawn) : { width: 0, height: 0, count: 0 };
        },
        find(target) {
            const element = target instanceof Element ? target.closest('.fish') : null;
            if (!element) return undefined;
            for (const drawn of shown.values()) if (drawn.element === element) return drawn.member;
            return undefined;
        },
        nearest(x, y, reach) {
            let found: Member | undefined;
            let best = reach;
            for (const { line, member, opacity } of shown.values()) {
                if (opacity < 1) continue;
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
                    if (drawn.swims || turn)
                        paintSwimming(drawn.line, drawn.member.fish, facing, swimmer.personality.swim.body);
                    else paint(drawn.line, drawn.member.fish, facing);
                    drawn.element.classList.toggle('fish-turning', turn !== undefined);
                    drawn.facing = facing;
                    drawn.turning = turn && {
                        turn,
                        characters: turnCharacters(drawn.member.fish, facing),
                        glyphs: [...drawn.line.querySelectorAll<HTMLElement>('.fish-glyph')],
                        looks: [],
                        seconds: -1
                    };
                }
                if (drawn.swims) swimAt(drawn.line, swimmer.beat, swimmer.pace);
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
                // Centred under its fish, the name moves along by a wall so it stays in the tank; written on a change
                const { widths } = drawn;
                const shift = Math.round(nameShift(swimmer.x + (widths.line - widths.name) / 2, widths.name, room));
                if (shift === drawn.shift) continue;
                drawn.name.style.setProperty('--name-shift', `${shift}px`);
                drawn.shift = shift;
            }
        },
        resize(width) {
            room = width;
        },
        launch(id, setOff) {
            const drawn = shown.get(id);
            if (!drawn) return;
            const { line, name } = drawn;
            // Unseen, its name too, till the preview has gathered itself and gone
            const unseen = [line, ...(name ? [name] : [])].map((element) =>
                element.animate([{ opacity: 0 }], { fill: 'forwards' })
            );
            launching = unseen;
            void setOff.then((from) => {
                // Landed meanwhile, held still: it shows where it swims already
                if (launching !== unseen) return;
                launching = undefined;
                for (const hold of unseen) hold.cancel();
                const to = line.getBoundingClientRect();
                if (!to.width) return;
                // From the preview's characters, their middle and size, to the fish's own, where the world has it now;
                // its fish leans as it climbs or dives (place), so the way is turned back into the fish's own (as the
                // fish leans more or less on the way, its line sways a little with it)
                const way = {
                    x: from.left + from.width / 2 - (to.left + to.width / 2),
                    y: from.top + from.height / 2 - (to.top + to.height / 2)
                };
                const { a, b } = new DOMMatrixReadOnly(getComputedStyle(drawn.element).transform);
                const lean = Math.atan2(b, a);
                const start: Offset = {
                    x: way.x * Math.cos(lean) + way.y * Math.sin(lean),
                    y: way.y * Math.cos(lean) - way.x * Math.sin(lean),
                    scale: from.width / drawn.widths.line
                };
                const frames = Array.from({ length: LAUNCH_FRAMES + 1 }, (_, frame) => {
                    const { x, y, scale } = launchPath(start, frame / LAUNCH_FRAMES);
                    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})` };
                });
                line.animate(frames, { id: 'launch', duration: LAUNCH.swim * 1000 });
                name?.animate([{ opacity: 0 }, { opacity: 1 }], {
                    duration: LAUNCH.name * 1000,
                    delay: LAUNCH.swim * 1000,
                    fill: 'backwards'
                });
            });
        },
        land() {
            // Not set off yet: it shows where it swims
            for (const hold of launching ?? []) hold.cancel();
            launching = undefined;
            for (const { line, name } of shown.values())
                for (const flight of [...line.getAnimations(), ...(name?.getAnimations() ?? [])]) flight.finish();
        }
    };
}
