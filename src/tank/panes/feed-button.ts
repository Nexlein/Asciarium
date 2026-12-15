// Feeding the fish, the page's side (docs/adr/0038-feeding-the-fish.md): the Feed button. A mouse or a finger turns it
// on, and each press on the water then drops a pinch of food above it; the button again, Escape, or a pane opening
// turns it off. Off, it is a plain button to a key or an assistive tech's click: a pinch falls at once, where the page
// chooses, as no pointer says where. On, it is a toggle button, pressed, and any click turns it off. With as many
// crumbs as the water holds (MAX_CRUMBS in world/sim/crumbs.ts), nothing drops and the status line says why, till the
// fish eat some or the crumbs on the sand fade: the water loses its cursor for food, and the button, once off, reads as
// unavailable. A moment after a pinch falls in, the status line says how many fish came to eat. Reduced motion hides
// the button, the pause turns it off: no food falls in still water. Nothing is sent: the crumbs are this visit's only.
import type { Lang } from '../../core/lang.ts';
import { holdStill, prefersReducedMotion } from '../../ui/motion.ts';
import { partsIn } from '../../ui/parts.ts';
import { FOOD } from '../pixel-art/icons.ts';
import { showIcon } from './pill.ts';
import { fedText, fullText } from '../words.ts';

/** How long the status line keeps what it said, in milliseconds: emptied, it says the same again for the next pinch. */
const SAID_FOR = 4000;

/** The Feed button's parts (index.html), or undefined when one is missing: the tank, the button under the words, its
 * icon, and the status line. */
export function feedParts(tank: HTMLElement, words: HTMLElement) {
    const found = partsIn(words, {
        button: ['.intro-feed', HTMLButtonElement],
        icon: ['.intro-feed .pill-icon', HTMLElement],
        said: ['.intro-fed', HTMLElement]
    });
    return found && { tank, ...found };
}

type FeedParts = NonNullable<ReturnType<typeof feedParts>>;

/** What the page does with the visitor's food. */
export interface FeedHandlers {
    /** Where across a pinch asked for with a key falls, in the tank's pixels. */
    spot(): number;
    /** A pinch falls in at `x` across, in the tank's pixels: how many crumbs fell, none in a full tank. */
    drop(x: number): number;
}

export interface Feeder {
    /** Whether a press on the water drops a pinch: the button is on. */
    feeding(): boolean;
    /** A pinch at `x` across, in the tank's pixels; said so if the water is full. */
    drop(x: number): void;
    /** Whether the water holds all the crumbs it can: call it each frame, the button follows. */
    fill(full: boolean): void;
    /** The button goes off: a pane opened. */
    stop(): void;
    /** Follows the pause and reduced motion: call it when either changes. */
    sync(): void;
    /** Says how many fish came to the last pinch told of, if any. */
    tell(news: readonly { fish: number }[]): void;
}

export function createFeeder({ tank, button, icon, said }: FeedParts, lang: Lang, to: FeedHandlers): Feeder {
    showIcon(icon, FOOD);
    let on = false;
    let full = false;
    let emptying: number | undefined;
    // The same words again are emptied first, then said on the next frame: a screen reader skips an unchanged line
    const say = (text: string) => {
        clearTimeout(emptying);
        if (said.textContent === text) {
            said.textContent = '';
            requestAnimationFrame(() => (said.textContent = text));
        } else said.textContent = text;
        emptying = window.setTimeout(() => (said.textContent = ''), SAID_FOR);
    };
    const drop = (x: number) => {
        if (to.drop(x) === 0) say(fullText(lang));
    };
    // Unavailable while held still, or full and off: a button that is on still turns off. The water shows the
    // cursor for food (src/styles/tank/creatures.css) only while a press on it drops food. Off, no aria-pressed, on
    // purpose: a key or an assistive tech's click on it drops a pinch at once and never turns it on, so a screen reader
    // hears a plain button, not a toggle that never turns (docs/adr/0038-feeding-the-fish.md)
    const show = () => {
        button.setAttribute('aria-disabled', String(holdStill() || (full && !on)));
        if (on) button.setAttribute('aria-pressed', 'true');
        else button.removeAttribute('aria-pressed');
        tank.classList.toggle('tank-feeding', on && !full);
    };
    const turn = (next: boolean) => {
        on = next;
        show();
    };
    button.addEventListener('click', (event) => {
        if (holdStill()) return;
        if (on) return turn(false);
        if (full) return say(fullText(lang));
        // Off, with no pointer: a pinch at once
        if (event.detail === 0) return drop(to.spot());
        turn(true);
    });
    window.addEventListener('keydown', (event) => {
        if (on && event.key === 'Escape' && !event.defaultPrevented) turn(false);
    });
    const sync = () => {
        button.hidden = prefersReducedMotion();
        if (holdStill()) on = false;
        show();
    };
    sync();
    return {
        feeding: () => on,
        drop,
        fill(next) {
            if (next === full) return;
            full = next;
            show();
        },
        stop: () => turn(false),
        sync,
        tell(news) {
            const last = news.at(-1);
            if (last) say(fedText(last.fish, lang));
        }
    };
}
