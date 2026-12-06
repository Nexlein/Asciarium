// The world drawn into the page (docs/adr/0018-tank-engine.md): one <span> per thing that moves, built once with
// textContent, moved by its transform alone; a glyph is written only when it changes. No layout is read here.
import type { Bubble } from './sim.ts';

/** How far a plane overhangs the tank on each side (.plane in src/styles/tank.css): world points sit this far in. */
export const OVERHANG = 24;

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
