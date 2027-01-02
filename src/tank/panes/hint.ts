// The hint a first visit finds under the words (docs/design/visitor.md, "The first visit";
// docs/adr/0040-a-hint-for-a-first-visit.md): what the visitor can do that no button shows, a line each, ticked as they
// do it: looking at a fish's card, and feeding the fish while they may. It hangs where a pane does, and an open pane
// covers it. Once every line is ticked, or the visitor puts it away, it folds for good in this browser, nothing sent.
// Each line has words for a mouse and for a finger: which of them shows is the stylesheet's choice
// (src/styles/tank/panes.css).
import { easeOut, holdStill } from '../../ui/motion.ts';
import { partsIn } from '../../ui/parts.ts';
import { withStorage } from '../../ui/storage.ts';
import { within } from '../world/chance.ts';
import type { Range } from '../world/chance.ts';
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
/** The bubbles before it as it shows, one after another, `every` milliseconds apart, each drawn as it rises: how long
 * it takes, in milliseconds; where it starts and where it ends, in pixels under its place (up is less); how much of it
 * shows at most, and how far through its rise it shows the most. */
const BUBBLE = {
    every: 200,
    took: [1400, 1800],
    from: [6, 10],
    to: [-34, -22],
    most: [0.8, 1],
    at: [0.2, 0.3]
} as const satisfies { every: number } & Record<'took' | 'from' | 'to' | 'most' | 'at', Range>;

/** Whether this browser put the hint away. Storage blocked: not known, so it shows. */
export function wasHintPutAway(): boolean {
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

/** The hint's parts under these words (index.html), or undefined when one is missing: the hint, the bubbles over it,
 * its line for each step, the button that puts it away, and the row of the words' buttons before it. */
export function hintParts(words: HTMLElement) {
    const found = partsIn(words, {
        hint: ['.hint', HTMLElement],
        look: ['.hint-look', HTMLElement],
        feed: ['.hint-feed', HTMLElement],
        close: ['.hint-close', HTMLButtonElement],
        row: ['.intro-fish', HTMLElement]
    });
    if (!found) return undefined;
    const { hint, look, feed, close, row } = found;
    const bubbles = [...hint.querySelectorAll('.hint-bubbles span')].filter((span) => span instanceof HTMLElement);
    return { hint, bubbles, lines: { look, feed }, close, row };
}

export type HintParts = NonNullable<ReturnType<typeof hintParts>>;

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
    // It rises from the water, its bubbles before it, each in its own way, unless held still: played once, so the
    // pause let go later plays nothing again. At the stylesheet's pace (--ease-out)
    const rise = () => {
        if (holdStill()) return;
        hint.animate({ opacity: [0, 1], translate: ['0 10px', '0 0'] }, { duration: RISING, easing: easeOut(hint) });
        // The visit's own draws, as the UI's are, not the tank's seed
        const random = Math.random;
        for (const [index, bubble] of bubbles.entries())
            bubble.animate(
                [
                    { opacity: 0, translate: `0 ${within(random, BUBBLE.from)}px` },
                    { opacity: within(random, BUBBLE.most), offset: within(random, BUBBLE.at) },
                    { opacity: 0, translate: `0 ${within(random, BUBBLE.to)}px` }
                ],
                { duration: within(random, BUBBLE.took), delay: index * BUBBLE.every, easing: 'ease-out' }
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
            if (wasHintPutAway()) return;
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
