// The world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per thing that moves, built once with
// textContent, moved by its transform alone; a glyph is written only when it changes. No layout is read here.
import { drawFish, fishSegments } from '../../shared/fish.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Lang } from '../core/lang.ts';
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

/** How wide a character of the mono font is, per pixel of font size: measured once on a canvas, so a fish's width
 * needs no layout read, and follows the fallback font if IBM Plex Mono failed to load. */
let advance: number | undefined;
function measureAdvance(): number {
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return 0.6;
    context.font = MEASURED_FONT;
    return context.measureText('x'.repeat(10)).width / 1000;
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
    /** The size of the name under the visitor's own fish, read from the page: on a visitor's action only. */
    nameSize(id: string): { width: number; bottom: number } | undefined;
}

/** Draws the cast into the planes, far, middle and near: a span per fish, its own fish's name under it. */
export function fishDrawer(planes: readonly [HTMLElement, HTMLElement, HTMLElement]): ShownFish {
    const shown = new Map<string, Drawn>();
    let held: HTMLElement | undefined;
    // Sets the fish's font size for this screen, and returns its width
    const fit = ({ member, element }: Drawn) => {
        const size = fishSize(member.depth);
        element.style.fontSize = `${size}px`;
        advance ??= measureAdvance();
        return Array.from(drawFish(member.fish)).length * size * advance;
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
            const drawn: Drawn = { element, line, name, member, facing: undefined, opacity: 1 };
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
        nameSize(id) {
            const name = shown.get(id)?.name;
            return name && { width: name.offsetWidth, bottom: name.offsetTop + name.offsetHeight };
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
            }
        }
    };
}
