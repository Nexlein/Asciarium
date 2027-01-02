// What the world asks of what draws its fish (src/tank/draw/fish/render.ts), so it runs in Node without a page. Pure:
// no page.
import type { Member } from './cast.ts';
import type { Swimmer } from '../sim.ts';

/** A fish's line as drawn, in pixels. */
type Size = Pick<Swimmer, 'width' | 'height' | 'count' | 'head'>;

/** What draws the fish (src/tank/draw/fish/render.ts). */
export interface FishDrawer {
    /** Builds a fish, and gives its size: its line's width and height in pixels, how many characters it has, and
     * how many of them are its head. */
    add(member: Member): Size;
    remove(id: string): void;
    /** Sets a fish's font size again for this screen, and gives its size. */
    refit(id: string): Size;
    /** Shows the name of a fish made meanwhile under it for this many seconds, now it is in sight (School.hear). */
    introduce(id: string, seconds: number): void;
    /** Places every fish; `opacity` says how far each has faded in, 0 to 1. */
    draw(fish: readonly Swimmer[], opacity: (id: string) => number): void;
}
