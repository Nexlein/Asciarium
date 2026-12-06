// The world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per thing that moves, built once with
// textContent, moved by its transform alone; a glyph is written only when it changes. Widths are measured on a canvas:
// the page's layout is read only on a visitor's action (nameBox, nearest).
import { drawFish, fishSegments } from '../../shared/fish.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Lang } from '../core/lang.ts';
import type { NameBox } from './card.ts';
import type { Member } from './cast.ts';
import type { FishDrawer } from './school.ts';
import { screen } from './screen.ts';
import type { Bubble, Depth, Swimmer } from './sim.ts';
import { marksText, statesText } from './words.ts';

/** How far a plane overhangs the tank on each side (.plane in src/styles/tank.css): world points sit this far in. */
export const OVERHANG = 24;

/** A fish's font size on each plane, far to near, in pixels: on a wide screen, on a phone (14 at least there, as
 * docs/adr/0010-accessibility-and-motion.md asks). */
const FISH_SIZE = { wide: [14, 18, 23], phone: [14, 16, 19] } as const;

/** The fish's font, as .fish in src/styles/tank.css and --font-mono in tokens.css, at 100 px. */
const MEASURED_FONT = '500 100px "IBM Plex Mono", ui-monospace, monospace';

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

/** How wide a character of the mono font is, per pixel of font size: measured once, so a fish's width needs no layout
 * read, and follows the fallback font if IBM Plex Mono failed to load. */
let advance: number | undefined;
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

/** Places an element at a point of the tank, in a plane. */
function place(element: HTMLElement, x: number, y: number): void {
    element.style.transform = `translate(${(x + OVERHANG).toFixed(1)}px, ${(y + OVERHANG).toFixed(1)}px)`;
}

/** Draws the world's bubbles into `plane`: a span for each new one, gone with its bubble. */
export function bubbleDrawer(plane: HTMLElement): (bubbles: readonly Bubble[]) => void {
    const shown = new Map<number, { element: HTMLElement; glyph: string }>();
    return (bubbles) => {
        const live = new Set<number>();
        for (const bubble of bubbles) {
            live.add(bubble.id);
            let drawn = shown.get(bubble.id);
            if (!drawn) {
                const element = document.createElement('span');
                element.className = bubble.marked ? 'bubble bubble-marked' : 'bubble';
                plane.append(element);
                drawn = { element, glyph: '' };
                shown.set(bubble.id, drawn);
            }
            if (drawn.glyph !== bubble.glyph) {
                drawn.element.textContent = bubble.glyph;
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
export function fishSize(depth: Depth): number {
    return FISH_SIZE[screen()][depth];
}

/** Writes the fish's line facing its way: one span per run of one colour, its hue through a custom property. */
export function paint(line: HTMLElement, fish: Fish, facing: 'right' | 'left'): void {
    line.replaceChildren(
        ...fishSegments(fish, facing).map(({ text, colour }) => {
            const part = document.createElement('span');
            part.className = colour === 'ink' ? 'fish-part fish-ink' : 'fish-part';
            if (colour !== 'ink') part.style.setProperty('--hue', String(colour));
            part.textContent = text;
            return part;
        })
    );
}

/** A span with a class and its text: a piece of a card or of a row of the list. */
export function piece(className: string, text = ''): HTMLElement {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
}

/** A fish's marks as pills, then its states as quieter ones (words.ts: marksText, statesText). */
export function pills(member: Member, lang: Lang): HTMLElement[] {
    return [
        ...marksText(member, lang).map((mark) => piece('mark', mark)),
        ...statesText(member, lang).map((state) => piece('mark mark-quiet', state))
    ];
}

/** Gives an element its fish's body colour to glow in: its hue as --hue, or .glow-ink for the text colour. */
export function glowLike(element: HTMLElement, fish: Fish): void {
    const { body } = fish.colours;
    element.classList.toggle('glow-ink', body === 'ink');
    if (body !== 'ink') element.style.setProperty('--hue', String(body));
}

interface Drawn {
    element: HTMLElement;
    line: HTMLElement;
    name: HTMLElement | undefined;
    member: Member;
    /** The way its line was last written, none before the first draw. */
    facing: 'right' | 'left' | undefined;
    opacity: number;
    /** The widths of its line and of the name under it (the visitor's own fish), and how far the name was last moved
     * along to stay in the tank, in pixels. */
    widths: { line: number; name: number };
    shift: number;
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
}

/** Draws the cast into the planes, far, middle and near: a span per fish, its own fish's name under it. */
export function fishDrawer(planes: readonly [HTMLElement, HTMLElement, HTMLElement]): ShownFish {
    const shown = new Map<string, Drawn>();
    let held: HTMLElement | undefined;
    let room = Infinity;
    // Sets the fish's font size for this screen, and returns its width; measures the name under it, if any
    const fit = (drawn: Drawn) => {
        const { member, element, name } = drawn;
        const size = fishSize(member.depth);
        element.style.fontSize = `${size}px`;
        advance ??= measureAdvance();
        drawn.widths = {
            line: Array.from(drawFish(member.fish)).length * size * advance,
            name: name ? nameWidth(member.fish.name) : 0
        };
        return drawn.widths.line;
    };
    return {
        add(member) {
            const element = document.createElement('span');
            element.className = 'fish';
            const line = document.createElement('span');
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
                facing: undefined,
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
        width(id) {
            const drawn = shown.get(id);
            return drawn ? fit(drawn) : 0;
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
                if (drawn.facing !== swimmer.facing) {
                    paint(drawn.line, drawn.member.fish, swimmer.facing);
                    drawn.facing = swimmer.facing;
                }
                const seen = opacity(swimmer.id);
                if (seen !== drawn.opacity) {
                    drawn.element.style.opacity = seen === 1 ? '' : seen.toFixed(2);
                    // A fish fading in or out cannot be looked at: half there, it would soon be gone
                    drawn.element.classList.toggle('fish-fading', seen < 1);
                    drawn.opacity = seen;
                }
                place(drawn.element, swimmer.x, swimmer.y);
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
        }
    };
}
