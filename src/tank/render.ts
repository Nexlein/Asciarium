// The world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per thing that moves, built once with
// textContent, moved by its transform alone; a glyph is written only when it changes. No layout is read here.
import { drawFish, fishSegments } from '../../shared/fish.ts';
import type { Fish } from '../../shared/fish.ts';
import type { Member } from './cast.ts';
import type { FishDrawer } from './school.ts';
import { screen } from './screen.ts';
import type { Bubble, Depth, Swimmer } from './sim.ts';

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

/** A fish's font size on this screen. */
function fishSize(depth: Depth): number {
    return FISH_SIZE[screen()][depth];
}

/** Writes the fish's line facing its way: one span per run of one colour, its hue through a custom property. */
function paint(line: HTMLElement, fish: Fish, facing: 'right' | 'left'): void {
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

interface Drawn {
    element: HTMLElement;
    line: HTMLElement;
    member: Member;
    /** The way its line was last written, none before the first draw. */
    facing: 'right' | 'left' | undefined;
    opacity: number;
}

/** Draws the cast into the planes, far, middle and near: a span per fish, its own fish's name under it. */
export function fishDrawer(planes: readonly [HTMLElement, HTMLElement, HTMLElement]): FishDrawer {
    const shown = new Map<string, Drawn>();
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
            if (member.own) {
                const label = document.createElement('span');
                label.className = 'fish-own';
                label.textContent = member.fish.name;
                element.append(label);
            }
            planes[member.depth].append(element);
            const drawn: Drawn = { element, line, member, facing: undefined, opacity: 1 };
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
                    drawn.opacity = seen;
                }
                place(drawn.element, swimmer.x, swimmer.y);
            }
        }
    };
}
