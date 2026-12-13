// Feeding the fish, the page's side (docs/adr/0038-feeding-the-fish.md): the Feed button. A mouse or a finger turns it
// on, and each press on the water then drops a pinch of food above it; the button again, Escape, or a pane opening
// turns it off. Off, it is a plain button to a key or an assistive tech's click: a pinch falls at once, where the page
// chooses, as no pointer says where. On, it is a toggle button, pressed, and any click turns it off. A moment after a pinch falls in, a status line says how many fish came to eat. Reduced motion hides the
// button, the pause turns it off: no food falls in still water. Nothing is sent: the crumbs are this visit's only.
import type { Lang } from '../core/lang.ts';
import { holdStill, prefersReducedMotion } from '../ui/motion.ts';
import { FOOD } from './pixel-art/icons.ts';
import { showIcon } from './pill.ts';
import { fedText } from './words.ts';

/** How long the status line keeps what it said, in milliseconds: emptied, it says the same again for the next pinch. */
const SAID_FOR = 4000;

export interface FeedParts {
    tank: HTMLElement;
    button: HTMLButtonElement;
    icon: HTMLElement;
    said: HTMLElement;
}

export function feedParts(tank: HTMLElement, words: HTMLElement): FeedParts | undefined {
    const button = words.querySelector<HTMLButtonElement>('.intro-feed');
    const icon = button?.querySelector<HTMLElement>('.pill-icon');
    const said = words.querySelector<HTMLElement>('.intro-fed');
    if (!button || !icon || !said) return undefined;
    return { tank, button, icon, said };
}

/** What the page does with the visitor's food. */
export interface FeedHandlers {
    /** Where across a pinch asked for with a key falls, in the tank's pixels. */
    spot(): number;
    /** A pinch falls in at `x` across, in the tank's pixels. */
    drop(x: number): void;
}

export interface Feeder {
    /** Whether a press on the water drops a pinch: the button is on. */
    feeding(): boolean;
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
    let emptying: number | undefined;
    const turn = (next: boolean) => {
        on = next;
        if (next) button.setAttribute('aria-pressed', 'true');
        else button.removeAttribute('aria-pressed');
        tank.classList.toggle('tank-feeding', next);
    };
    button.addEventListener('click', (event) => {
        if (holdStill()) return;
        // Off, with no pointer: a pinch at once
        if (!on && event.detail === 0) return to.drop(to.spot());
        turn(!on);
    });
    window.addEventListener('keydown', (event) => {
        if (on && event.key === 'Escape' && !event.defaultPrevented) turn(false);
    });
    const sync = () => {
        button.hidden = prefersReducedMotion();
        button.setAttribute('aria-disabled', String(holdStill()));
        if (holdStill()) turn(false);
    };
    sync();
    return {
        feeding: () => on,
        stop: () => turn(false),
        sync,
        tell(news) {
            const last = news.at(-1);
            if (!last) return;
            said.textContent = fedText(last.fish, lang);
            clearTimeout(emptying);
            emptying = window.setTimeout(() => (said.textContent = ''), SAID_FOR);
        }
    };
}
