// The visitor's pause: remembered, and marked on <html> as html.still. The portfolio's own (src/ui/motion.ts there),
// for now without what only moving things need (holdStill, the reduced-motion setting, a change event): the tank
// brings them.

/**
 * localStorage key set (to '1') while the visitor holds every animation paused (a pause button); removed when
 * they set them going again. The head script (vite-plugins/head.ts) reads it too, and marks html.still before
 * the first paint, so CSS loops never start.
 */
const PAUSE_KEY = 'motion-paused';

/** True while the visitor holds every animation paused: html.still, which the head script sets from storage. */
export function motionPaused(): boolean {
    return document.documentElement.classList.contains('still');
}

/** Pause every animation on the site (`true`) or set them going again, remembered for the next pages and visits. */
export function pauseMotion(paused: boolean): void {
    document.documentElement.classList.toggle('still', paused);
    try {
        if (paused) localStorage.setItem(PAUSE_KEY, '1');
        else localStorage.removeItem(PAUSE_KEY);
    } catch {
        // Storage blocked: the pause holds on this page, it just isn't remembered
    }
}

/**
 * The pause as stored: another page may have switched it since this one was drawn (the back button restores it).
 * Undefined when storage is blocked: nothing is known, and this page's own pause stands.
 */
export function storedPause(): boolean | undefined {
    try {
        return !!localStorage.getItem(PAUSE_KEY);
    } catch {
        return undefined;
    }
}
