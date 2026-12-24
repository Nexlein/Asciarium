// A line a creature says, on the page (docs/adr/0077-passers-by.md): a small pane of glass that goes along with it
// (.passer-line in src/styles/tank/passers.css), hidden from screen readers as the creature is.
import type { Spot } from './talk.ts';

/** Seconds it takes to fade out (.passer-line-away). */
const FADES = 0.3;

export interface Line {
    readonly text: string;
    readonly width: number;
    readonly height: number;
    /** Whether it stands under its creature. */
    readonly isUnder: boolean;
    /** Stands it at this spot; without one it fades out where it is. Whether any of it still shows, this many seconds
     * on. */
    stand(spot: Spot | undefined, seconds: number): boolean;
    remove(): void;
}

/** Writes a line into the tank, over its planes. */
export function writeLine(tank: HTMLElement, text: string): Line {
    const element = document.createElement('p');
    element.className = 'passer-line glass';
    element.setAttribute('aria-hidden', 'true');
    element.textContent = text;
    tank.append(element);
    let left = FADES;
    let isUnder = false;
    return {
        text,
        width: element.offsetWidth,
        height: element.offsetHeight,
        get isUnder() {
            return isUnder;
        },
        stand(spot, seconds) {
            element.classList.toggle('passer-line-away', !spot);
            if (!spot) return (left -= seconds) > 0;
            left = FADES;
            element.style.transform = `translate(${spot.left.toFixed(1)}px, ${spot.top.toFixed(1)}px)`;
            element.style.setProperty('--along', `${spot.along.toFixed(1)}px`);
            ({ isUnder } = spot);
            element.classList.toggle('passer-line-under', isUnder);
            return true;
        },
        remove: () => element.remove()
    };
}
