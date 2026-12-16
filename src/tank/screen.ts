// Phone or wide screen: on a phone the tank shows fewer, smaller things, and src/styles/tank/motion-and-phone.css hides
// part of the decor at the same width. On a phone either way up, fewer fish swim and the light draws fewer pixels.
import type { Screen } from './world/screen-kind.ts';

/** A phone's width, as the media queries in src/styles/: tank/motion-and-phone.css, tank/words.css (wider than it),
 * base.css, seabed.css and legal.css. */
export const PHONE = '(width <= 640px)';

/** A phone either way up: a phone's width, or a touch screen whose short side is a phone's width (a phone on its side,
 * wide to the styles). */
export const HANDHELD = `${PHONE}, (pointer: coarse) and (height <= 640px)`;

/** The screen the tank is on now, as the styles see it: what is sized and laid out reads it. */
export function screen(): Screen {
    return window.matchMedia(PHONE).matches ? 'phone' : 'wide';
}

/** The device the tank runs on now, for what costs the most to run (how many fish swim, the light's pixels): a phone
 * on its side is a phone still. A phone turned round stays one, and a tablet whose short side is wider than a phone
 * stays wide either way. */
export function device(): Screen {
    return window.matchMedia(HANDHELD).matches ? 'phone' : 'wide';
}
