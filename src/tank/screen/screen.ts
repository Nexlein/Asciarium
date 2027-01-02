// Phone or wide screen: on a phone the tank shows fewer, smaller things, and src/styles/tank/motion-and-phone.css hides
// part of the decor at the same width. On a phone either way up, fewer fish swim, the light draws fewer pixels, the
// text is 14 px at least (the owner's tag aside), and the name under your fish is measured at that size.
import type { Screen } from '../world/screen-kind.ts';
import { HANDHELD, PHONE } from '../world/screen-kind.ts';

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
