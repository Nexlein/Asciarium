// The hint a first visit finds under the words (docs/design.md, "The first visit";
// docs/adr/0040-a-hint-for-a-first-visit.md): what the visitor can do that no button shows, a line each, ticked as they
// do it: looking at a fish's card, and feeding the fish while they may. It hangs where a pane does, and an open pane
// covers it. Once every line is ticked, or the visitor puts it away, it folds for good in this browser, nothing sent.
// Each line has words for a mouse and for a finger: which of them shows is the stylesheet's choice
// (src/styles/tank/panes.css).
import { holdStill } from '../../ui/motion.ts';
import { withStorage } from '../../ui/storage.ts';
import type { Box } from '../world/sim.ts';
import { areaUnder } from './pane.ts';

/** What the hint teaches, in its order. */
const STEPS = ['look', 'feed'] as const;

export type HintStep = (typeof STEPS)[number];

/** localStorage key set (to '1') once the hint is put away: by the visitor, or with every line ticked. */
export const HINT_KEY = 'tank-hint';
/** How long the hint shows its last line ticked before it folds, in milliseconds. */
const FOLD_AFTER = 1200;
/** How long it takes to rise as it shows, and to fold, in milliseconds. */
const RISING = 600;
const FOLDING = 250;
/** How long each bubble before it takes to rise as it shows, one after another, in milliseconds. */
const BUBBLE = { took: 1600, every: 200 } as const;

/** Whether this browser put the hint away. Storage blocked: not known, so it shows. */
export function hintPutAway(): boolean {
    return withStorage((storage) => storage.getItem(HINT_KEY) === '1') ?? false;
}

/** Puts the hint away for the next visits; storage blocked, for this one only. */
export function putHintAway(): void {
    withStorage((storage) => storage.setItem(HINT_KEY, '1'));
}

/** Whether every step asked is done: feeding is asked only while its button shows (not with reduced motion). */
export function allDone(done: ReadonlySet<HintStep>, feeds: boolean): boolean {
    return STEPS.every((step) => done.has(step) || (step === 'feed' && !feeds));
}

/** The hint's parts in the page (index.html): the hint, the bubbles over it, its line for each step, the button that
 * puts it away, and the row of the words' buttons before it. */
export interface HintParts {
    hint: HTMLElement;
    bubbles: HTMLElement[];
    lines: Record<HintStep, HTMLElement>;
    close: HTMLButtonElement;
    row: HTMLElement;
}

/** The hint's parts under these words, or undefined when one is missing. */
export function hintParts(words: HTMLElement): HintParts | undefined {
    const hint = words.querySelector<HTMLElement>('.hint');
    const look = hint?.querySelector<HTMLElement>('.hint-look');
    const feed = hint?.querySelector<HTMLElement>('.hint-feed');
    const close = hint?.querySelector<HTMLButtonElement>('.hint-close');
    const row = words.querySelector<HTMLElement>('.intro-fish');
    if (!hint || !look || !feed || !close || !row) return undefined;
    const bubbles = [...hint.querySelectorAll<HTMLElement>('.hint-bubbles span')];
    return { hint, bubbles, lines: { look, feed }, close, row };
}

/** What the hint asks of the tank. */
export interface HintHandlers {
    /** Whether the button to feed shows (feed-button.ts): not with reduced motion. Paused, it shows, off for now, and
     * the hint still asks for it. */
    feeds(): boolean;
    /** It showed or folded: the words are laid out again. */
    changed(): void;
}

export interface Hint {
    /** Shows it, once the fish are in: unless put away in this browser, or every step done already, which puts it
     * away. Once a visit. */
    offer(): void;
    /** The visitor did this: its line ticks, shown or not yet; the last one, shown, folds the hint a moment later. */
    did(step: HintStep): void;
    /** The motion allowed changed (the pause, reduced motion): the line for food may have come or gone with its
     * button, so the words are laid out again; nothing left to do, it folds a moment later. */
    sync(): void;
    /** Its box with the words', measured, while it shows; undefined while folded. When the tank is laid out. */
    area(): Box | undefined;
}

export function createHint({ hint, bubbles, lines, close, row }: HintParts, to: HintHandlers): Hint {
    const done = new Set<HintStep>();
    let offered = false;
    let folding = 0;
    const finished = () => allDone(done, to.feeds());
    // The line for food goes with its button
    const askFood = () => {
        lines.feed.hidden = !to.feeds();
    };
    // It rises from the water, its bubbles before it, unless held still: played once, so the pause let go later plays
    // nothing again. At the stylesheet's pace (--ease-out)
    const rise = () => {
        if (holdStill()) return;
        const easing = getComputedStyle(hint).getPropertyValue('--ease-out').trim() || 'ease-out';
        hint.animate({ opacity: [0, 1], translate: ['0 10px', '0 0'] }, { duration: RISING, easing });
        for (const [index, bubble] of bubbles.entries())
            bubble.animate(
                [
                    { opacity: 0, translate: '0 8px' },
                    { opacity: 0.9, offset: 0.25 },
                    { opacity: 0, translate: '0 -28px' }
                ],
                { duration: BUBBLE.took, delay: index * BUBBLE.every, easing: 'ease-out' }
            );
    };
    // Put away for good, it fades out, unless held still; the focus, if it was in it, goes back to the last of the
    // words' buttons, which come before it
    const fold = () => {
        clearTimeout(folding);
        putHintAway();
        const gone = () => {
            const ours = hint.contains(document.activeElement);
            hint.hidden = true;
            to.changed();
            if (ours) [...row.querySelectorAll('button')].findLast((button) => !button.hidden)?.focus();
        };
        if (holdStill()) return gone();
        // Kept faded until hidden: it never shows again this visit
        void hint
            .animate(
                { opacity: [1, 0], translate: ['0 0', '0 -6px'] },
                { duration: FOLDING, easing: 'ease-in', fill: 'forwards' }
            )
            .finished.then(gone, gone);
    };
    const foldSoon = () => {
        clearTimeout(folding);
        folding = window.setTimeout(fold, FOLD_AFTER);
    };
    close.addEventListener('click', fold);
    return {
        offer() {
            if (offered) return;
            offered = true;
            if (finished()) return putHintAway();
            if (hintPutAway()) return;
            askFood();
            hint.hidden = false;
            to.changed();
            rise();
        },
        did(step) {
            if (done.has(step)) return;
            done.add(step);
            lines[step].classList.add('hint-done');
            if (!hint.hidden && finished()) foldSoon();
        },
        sync() {
            if (hint.hidden) return;
            askFood();
            to.changed();
            // Motion back before the fold: the line for food asks again, so the hint stays
            if (finished()) foldSoon();
            else clearTimeout(folding);
        },
        area() {
            const words = hint.offsetParent;
            return !hint.hidden && words instanceof HTMLElement ? areaUnder(words, hint) : undefined;
        }
    };
}
