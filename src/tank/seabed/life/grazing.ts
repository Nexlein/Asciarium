// What lives on the sand and eats the crumbs the fish leave there (docs/adr/0086-the-water-is-alive.md): which crumbs
// are within its reach, and whether it goes for them. Pure: no page.
import { within } from '../../world/chance.ts';
import type { Random } from '../../world/chance.ts';
import { GRID } from '../grid.ts';

/** A place, in pixels: in the floor's plane, from its left and from the grid's foot, down. */
export interface Spot {
    x: number;
    y: number;
}

/** A way across the floor: a place for each column. */
export type Way = Spot[];

/** A crumb on the sand. */
export interface Morsel extends Spot {
    id: number;
}

/** What becomes of the crumbs on the sand: those eaten now, and those something is on its way to, each with the
 * seconds it still needs. */
export interface Grazed {
    eaten: number[];
    awaited: { id: number; seconds: number }[];
}

/** Whether a crumb is kept from a creature so wide, in pixels. */
type Kept = (morsel: Spot, wide: number) => boolean;

/** A creature that eats there: the crab (crab.ts), a snail or a shrimp (crawler.ts). */
export interface Grazer {
    /** What it does of the crumbs on the sand now: call it as time goes by, with none on it too. It eats all it
     * reaches; one that stays by the crumb it goes to leaves those `isKept` from a creature so wide. */
    graze(morsels: readonly Morsel[], isKept: Kept): Grazed;
    /** Whether a creature so wide leaves it a crumb, lest it ends up on top of it. */
    keeps: Kept;
    /** Holds it where it is, or lets it go on. */
    hold(isHeld: boolean): void;
    /** Ends its motion. */
    stop(): void;
}

/** How often a creature goes for the crumbs on the sand: its own. */
const ANSWERS = [0.5, 1] as const;

/** Whether a creature goes for the crumbs on the sand now: it makes up its mind as the first comes to rest, and again
 * once none is left. */
export function whim(random: Random): (morsels: readonly Morsel[]) => boolean {
    const answers = within(random, ANSWERS);
    let goes: boolean | undefined;
    return ({ length }) => {
        goes = length > 0 ? (goes ?? random() < answers) : undefined;
        return goes ?? false;
    };
}

/** How far off its middle a creature reaches a crumb, a share of its width; and how much higher or lower, in pixels: a
 * row and a half, so one down on the sand leaves those up on a rock. */
const REACH = { across: 0.4, up: 1.5 * GRID.line } as const;

/** Whether a creature so wide reaches a crumb from where it stands, its left on this spot. */
export function reaches({ x, y }: Spot, wide: number, morsel: Spot): boolean {
    return Math.abs(x + wide / 2 - morsel.x) <= wide * REACH.across && Math.abs(y - morsel.y) <= REACH.up;
}
