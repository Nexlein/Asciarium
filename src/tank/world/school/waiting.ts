// The fish that wait for a place in the tank (docs/design/who-swims.md, "Fish on the page"): those of the latest list,
// less those that must not come back on this visit, and those made since the page came, which come in first, in their
// own time. Who takes whose place: cast.ts; when: school.ts. Pure: no page.
import type { Fish } from '../../../../shared/fish.ts';
import { newsOf, span } from './cast.ts';
import type { Member } from './cast.ts';

export interface Waiting {
    /** Those a swap may bring in: one on its way out swims still, and may come back once it is gone, not before; one
     * just made comes in its own time. */
    others(): Fish[];
    /** Whether any made since waits. */
    hasMade(): boolean;
    /** The oldest made since, which waits no more. */
    nextMade(): Fish | undefined;
    /** This fish never comes back on this visit. */
    bar(id: string): void;
    /** The list asked again, the highest number first: swaps draw from it from now on, and at most `most` of those
     * made since come in. What it changes in the cast, where those `staying` stay. */
    hear(
        list: readonly Fish[],
        cast: readonly Member[],
        staying: readonly (string | undefined)[],
        most: number
    ): ReturnType<typeof newsOf>;
}

export function startWaiting(latest: readonly Fish[], isLeaving: (id: string) => boolean): Waiting {
    let pool = [...latest];
    const barred = new Set<string>();
    // The highest number a list has held, and the fish made since, the oldest first
    let heardTo = span(latest).to;
    let made: Fish[] = [];
    return {
        others: () => pool.filter(({ id }) => !isLeaving(id) && !made.some((fish) => fish.id === id)),
        hasMade: () => made.length > 0,
        nextMade: () => made.shift(),
        bar(id) {
            barred.add(id);
            pool = pool.filter((fish) => fish.id !== id);
            made = made.filter((fish) => fish.id !== id);
        },
        hear(list, cast, staying, most) {
            pool = list.filter(({ id }) => !barred.has(id));
            const news = newsOf(cast, list, { heardTo, made, barred, staying }, most);
            made = news.made;
            heardTo = Math.max(heardTo, span(list).to);
            return news;
        }
    };
}
