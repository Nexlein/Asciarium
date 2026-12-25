// What the unit tests of the creatures that pass by share: the four of them, and the water they cross.
import type { Waters } from './crossing.ts';
import { HABITS, KINDS } from './habits.ts';

/** Each kind, and what draws one. */
export const CREATURES = KINDS.map((kind) => [kind, HABITS[kind].draw] as const);

/** The room one of them has in a wide window, and on a phone. */
export const WIDE: Waters = { width: 1440, height: 900, top: 130, bottom: 710, beyond: 170, open: true };
export const PHONE: Waters = { width: 390, height: 844, top: 430, bottom: 704, beyond: 130, open: false };

/** How many of these are so, as a share of them all. */
export const share = <T>(list: readonly T[], is: (item: T) => boolean) => list.filter(is).length / list.length;
