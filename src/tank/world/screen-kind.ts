// Phone or wide screen: the kinds the world and the seabed size things for. Which one the page is on now is
// screen.ts's, which asks the browser with the media queries below.

export type Screen = 'phone' | 'wide';

/** A phone's width, as the media queries in src/styles/: tank/motion-and-phone.css, tank/words.css (wider than it),
 * base.css, seabed.css and legal.css. */
export const PHONE = '(width <= 640px)';

/** A phone either way up: a phone's width, or a touch screen whose short side is a phone's width (a phone on its side,
 * wide to the layout). By it, src/styles/tank/motion-and-phone.css keeps the words small and any text at 14 px at
 * least, the owner's tag aside. */
export const HANDHELD = `${PHONE}, (pointer: coarse) and (height <= 640px)`;
