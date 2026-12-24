// When the tank moves and when it is laid out again (docs/adr/0018-tank-engine.md): its frames run only while it is on
// screen, the page visible, and nothing holds it still (the pause, reduced motion); its layout follows its size, the
// fonts and the screen's pixel ratio, once they stop changing.
import { holdStill, onStillChange } from '../ui/motion.ts';

/** How long the tank waits once it stops changing before it is laid out again, in milliseconds. */
export const RELAYOUT_WAIT = 120;

/** Runs `frame` from requestAnimationFrame, with the seconds since the last frame and the frame's time, only while
 * the tank is on screen, the page visible, and nothing holds it still (the pause, reduced motion). Tells `onShown`
 * whenever the tank comes on screen or goes, the page shown or hidden: what moves apart from the frames (the seabed)
 * rests with them. Returns `wake`, which starts it again once it may run: called when what held it may have let go
 * (the pause and reduced motion it follows itself). */
export function runWhileShown(
    tank: HTMLElement,
    frame: (seconds: number, now: number) => void,
    onShown: (shown: boolean) => void
): () => void {
    let seen = true;
    let running = false;
    let last = 0;
    // Whether anything holds it still, as last changed: no query each frame
    let still = holdStill();
    const tick = (now: number) => {
        if (!seen || document.hidden || still) {
            running = false;
            return;
        }
        const seconds = last ? (now - last) / 1000 : 0;
        last = now;
        // Asked for before this one is drawn: an error in one frame stops no other
        requestAnimationFrame(tick);
        frame(seconds, now);
    };
    const wake = () => {
        still = holdStill();
        if (running || !seen || document.hidden || still) return;
        running = true;
        last = 0;
        requestAnimationFrame(tick);
    };
    // Held still, the next frame stops; let go, it starts again
    onStillChange(wake);
    const changed = () => {
        // A hidden page runs no frame, so none sees it hidden: the time away is none of the tank's
        last = 0;
        onShown(seen && !document.hidden);
        wake();
    };
    // One call may bring several changes, the oldest first: the last one says where the tank is now
    new IntersectionObserver((entries) => {
        seen = entries.at(-1)?.isIntersecting ?? seen;
        changed();
    }).observe(tank);
    document.addEventListener('visibilitychange', changed);
    return wake;
}

/** Lays the tank out again once it stops changing, not on every event: resizing the light's canvas clears it. The
 * tank changes with the window, and with the words it grows to hold (larger text, wider spacing). The words also
 * change alone, as a button comes in late (own.ts), and on a phone the fish swim under them. A font come in changes
 * the words, the name under the visitor's fish (fish-sizes.ts measures it) and the card: laid out again too. Returns
 * what lays it out so, for a change it does not see. */
export function relayoutOn(tank: HTMLElement, words: HTMLElement, layout: () => void): () => void {
    let resizing = 0;
    const relayout = () => {
        clearTimeout(resizing);
        resizing = window.setTimeout(layout, RELAYOUT_WAIT);
    };
    const watched = new ResizeObserver(relayout);
    watched.observe(tank);
    watched.observe(words);
    document.fonts.addEventListener('loadingdone', relayout);
    // The window moved to a screen of another pixel ratio, maybe at the same size: the light's canvas takes that
    // screen's pixels (light.ts). The query names the ratio of its time, so a new one waits for the next change
    const followRatio = (): void =>
        window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
            'change',
            () => {
                relayout();
                followRatio();
            },
            { once: true }
        );
    followRatio();
    return relayout;
}
