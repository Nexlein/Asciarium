// Phone or wide screen: on a phone the tank shows fewer, smaller things, and src/styles/tank/motion-and-phone.css hides
// part of the decor at the same width.
import type { Screen } from './world/screen-kind.ts';

/** A phone's width, as the media queries in src/styles/: tank/motion-and-phone.css, tank/words.css (wider than it),
 * base.css, seabed.css and legal.css. */
export const PHONE = '(width <= 640px)';

/** The screen the tank is on now. */
export function screen(): Screen {
    return window.matchMedia(PHONE).matches ? 'phone' : 'wide';
}
