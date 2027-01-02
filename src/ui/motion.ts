// Whether anything may move by itself: the visitor's pause (remembered, marked on <html> as html.still) and their
// reduced-motion setting, as the portfolio's own (src/ui/motion.ts there). Asciarium's own additions: an endless
// animation that starts paused under the pause, and the site's ease out, for what moves at runtime.
import { withStorage } from './storage.ts';

const REDUCED = '(prefers-reduced-motion: reduce)';

/**
 * True when the visitor asked for less motion: nothing moves by itself, and pictures are drawn once. A fresh query on
 * each call: a kept MediaQueryList stayed stale in WebKit when the setting changed during the visit.
 */
export function prefersReducedMotion(): boolean {
    return window.matchMedia(REDUCED).matches;
}

/**
 * localStorage key set (to '1') while the visitor holds every animation paused (a pause button); removed when
 * they set them going again. The head script (vite-plugins/head.ts) reads it too, and marks html.still before
 * the first paint, so CSS loops never start.
 */
export const PAUSE_KEY = 'motion-paused';

/** Fired on window when the pause is switched. */
const PAUSE_EVENT = 'motionpause';

/** True while the visitor holds every animation paused: html.still, which the head script sets from storage. */
export function motionPaused(): boolean {
    return document.documentElement.classList.contains('still');
}

/** Pause every animation on the site (`true`) or set them going again, remembered for the next pages and visits. */
export function pauseMotion(paused: boolean): void {
    document.documentElement.classList.toggle('still', paused);
    // Storage blocked: the pause holds on this page, it just isn't remembered
    withStorage((storage) => {
        if (paused) storage.setItem(PAUSE_KEY, '1');
        else storage.removeItem(PAUSE_KEY);
    });
    window.dispatchEvent(new Event(PAUSE_EVENT));
}

/**
 * The pause as stored: another page may have switched it since this one was drawn (the back button restores it).
 * Undefined when storage is blocked: nothing is known, and this page's own pause stands.
 */
export function storedPause(): boolean | undefined {
    return withStorage((storage) => !!storage.getItem(PAUSE_KEY));
}

/**
 * True when nothing may move by itself: the visitor paused animations here, or asked their system for less motion.
 * Loops and endless animations check this; what only follows the visitor's own input checks prefersReducedMotion().
 */
export function holdStill(): boolean {
    return motionPaused() || prefersReducedMotion();
}

/** An endless animation, started paused while the visitor holds animations paused: the tank's decor
 * (src/tank/draw/water/decor.ts) and the seabed's life (src/tank/seabed/life/life.ts) run on it. */
export function endless(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation {
    const animation = element.animate(keyframes, { iterations: Infinity, ...options });
    if (motionPaused()) animation.pause();
    return animation;
}

/** Holds these animations where they are, or lets them go on. */
export function holdAll(animations: Iterable<Animation>, isHeld: boolean): void {
    for (const animation of animations)
        if (isHeld) animation.pause();
        else animation.play();
}

/** Runs `fn` when holdStill() may have changed: the pause switched, or reduced motion turned on or off mid-visit. */
export function onStillChange(fn: () => void): void {
    window.addEventListener(PAUSE_EVENT, fn);
    window.matchMedia(REDUCED).addEventListener('change', fn);
}

/** The site's ease out (--ease-out in src/styles/tokens.css) as `element` reads it, so an animation started at runtime
 * keeps the stylesheet's pace; the browser's own ease out if the token is not there or not an easing, which would make
 * `animate` throw. */
export function easeOut(element: Element): string {
    const token = getComputedStyle(element).getPropertyValue('--ease-out').trim();
    return token && CSS.supports('animation-timing-function', token) ? token : 'ease-out';
}
