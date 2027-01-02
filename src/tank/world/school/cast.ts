// Who swims (docs/adr/0018-tank-engine.md): the visitor's own fish and the newest always, the others drawn from the
// latest fish the API sends (LIST_SIZE, shared/api.ts), and now and then one swapped for another. Plain data, no DOM.
import { LIST_SIZE, fishOf } from '../../../../shared/api.ts';
import type { Me, OwnFish } from '../../../../shared/api.ts';
import type { Fish } from '../../../../shared/fish.ts';
import { isOwners } from '../../../../shared/owner.ts';
import { drawOne, drawSeed, drawUpTo, drawWeighted } from '../chance.ts';
import type { Depth } from '../sim.ts';

/** A fish as it swims here: the owner's with a number drawn anew each time it comes, which its style, its bones and its
 * crown are drawn from (kingOf, src/tank/draw/king/king.ts), so the tank, its card, the list and its picture show the
 * same, and its ways too (personalityOf, personality.ts). */
export type Dressed = Fish & { dress?: number | undefined };

export interface Member {
    fish: Dressed;
    depth: Depth;
    /** The visitor's own fish: its name swims under it. */
    own: boolean;
    /** The highest number: its bubbles are marked. */
    newest: boolean;
    /** The visitor's own fish while reports hide it: only its maker sees it, and is told so. */
    hidden: boolean;
    /** Reported by the visitor on this visit, from the list. */
    reported: boolean;
}

/** Whether a fish swims with its name under it, for everyone who sees it: the visitor's own, and the owner's. */
export function isNamed({ own, fish }: Pick<Member, 'own' | 'fish'>): boolean {
    return own || isOwners(fish);
}

/** The middle plane, where a fish is seen best: the visitor's own swims there, the owner's, the newest, one found by
 * its link and one made meanwhile. */
export const MIDDLE: Depth = 1;

/** How likely a drawn fish is on each plane, far to near: the middle one half the time, the far and the near one a
 * quarter each. */
const DEPTHS = [
    { depth: 0, weight: 0.25 },
    { depth: 1, weight: 0.5 },
    { depth: 2, weight: 0.25 }
] as const satisfies readonly { depth: Depth; weight: number }[];

/** A drawn fish's plane, by DEPTHS. */
function drawDepth(random: () => number): Depth {
    return drawWeighted(random, DEPTHS).depth;
}

/** A member drawn from the pool: neither the visitor's fish nor the newest; the owner's dressed anew, unless it comes
 * dressed, as the row of a search showed it (src/tank/list/search.ts). */
function drawn(fish: Dressed, depth: Depth, random: () => number): Member {
    const dressed = isOwners(fish) ? { ...fish, dress: fish.dress ?? drawSeed(random) } : fish;
    return { fish: dressed, depth, own: false, newest: false, hidden: false, reported: false };
}

/** A fish that is not the visitor's, as it comes in on the middle plane: found by its link, the owner's on its visit,
 * or made meanwhile. Unmarked: only the list says which is the newest. */
export function stranger(fish: Dressed, random: () => number): Member {
    return drawn(fish, MIDDLE, random);
}

/** The members a swap or an arrival may take out: not the visitor's own fish, nor the owner's, which goes at times of
 * its own (VISITS, school.ts), nor those `kept` (held, or linked: see School.keep), nor the newest unless `newest`
 * says it may go (a newer fish arrives). */
function free(cast: readonly Member[], kept: readonly (string | undefined)[], newest = false): Member[] {
    return cast.filter(
        (member) =>
            !member.own && !isOwners(member.fish) && (newest || !member.newest) && !kept.includes(member.fish.id)
    );
}

/** Whether this fish is newer than that one, or that one is none. */
function isNewer(fish: Fish, than: Fish | undefined): boolean {
    return fish.number > (than?.number ?? -1);
}

/** The fish that swim first. `pool` is the API's list, the highest number first; `me` the visitor's own fish as the
 * API sees it: it swims while it swims, and while reports hide it, shown to its maker alone; `linked`, the fish the
 * page's link names, if any (docs/adr/0039-a-link-to-a-fish.md). The linked fish, the own fish, the newest and the
 * owner's, if the pool holds it (docs/adr/0068-the-owner-s-fish.md), come first, in that order, on the middle plane, so
 * they take the middle of the tank. */
export function firstCast(pool: readonly Fish[], me: Me, size: number, random: () => number, linked?: Fish): Member[] {
    const mine = fishOf(me);
    const hidden = me.status === 'hidden';
    // The visitor's own fish and the linked one may be newer than the list, which the edge keeps up to a minute
    // (server/rules.ts). Never the own fish hidden by reports, which such a list may still hold. A link to the
    // visitor's own fish brings it as theirs, as ever
    const other = linked?.id === mine?.id ? undefined : linked;
    const first = pool.find(({ id }) => !hidden || id !== mine?.id);
    const newest = [first, other, hidden ? undefined : mine].reduce<Fish | undefined>(
        (best, fish) => (fish && isNewer(fish, best) ? fish : best),
        undefined
    );
    const cast: Member[] = [];
    if (other) cast.push({ ...drawn(other, MIDDLE, random), newest: other.id === newest?.id });
    if (mine) cast.push({ ...drawn(mine, MIDDLE, random), own: true, newest: mine.id === newest?.id, hidden });
    if (newest && newest.id !== mine?.id && newest.id !== linked?.id)
        cast.push({ ...drawn(newest, MIDDLE, random), newest: true });
    const inCast = ({ id }: Fish) => cast.some((member) => member.fish.id === id);
    const owners = pool.find(isOwners);
    if (owners && !inCast(owners)) cast.push(drawn(owners, MIDDLE, random));
    // The rest drawn one by one, each taken out of `rest`, until the cast is full or nobody is left
    const rest = pool.filter((fish) => !inCast(fish));
    while (cast.length < size) {
        const [fish] = rest.splice(drawUpTo(random, rest.length - 1), 1);
        if (!fish) break;
        cast.push(drawn(fish, drawDepth(random), random));
    }
    return cast;
}

/** The visitor's own fish joins a cast it is not in, on the middle plane: made on this visit, or found by the cookie
 * once another tab made it. */
export function arrival(
    cast: readonly Member[],
    me: OwnFish,
    size: number,
    kept: readonly (string | undefined)[],
    random: () => number
): Joining {
    const mine = { ...drawn(me.fish, MIDDLE, random), own: true, hidden: me.status === 'hidden' };
    return joining(cast, mine, size, kept, random);
}

/** How a fish made during the visit joins: who comes, who leaves for it, who was the newest until then. */
interface Joining {
    coming: Member;
    leaving: Member | undefined;
    former: Member | undefined;
}

/** A fish made during the visit, the visitor's own (arrival) or someone else's, joins a cast it is not in. It is the
 * newest when it is newer than the newest swimming and no report hides it: that one, `former`, is then the newest no
 * more. The owner's, the first number, is so only while alone. A full cast makes room: a member who may leave does
 * (free); when nobody may, the cast holds one more. */
export function joining(
    cast: readonly Member[],
    member: Member,
    size: number,
    kept: readonly (string | undefined)[],
    random: () => number
): Joining {
    const before = cast.find(({ newest }) => newest);
    const mayBe = !member.hidden && (cast.length === 0 || !isOwners(member.fish));
    const newest = mayBe && isNewer(member.fish, before?.fish);
    const coming = { ...member, newest };
    const former = newest ? before : undefined;
    if (cast.length < size) return { coming, leaving: undefined, former };
    return { coming, leaving: drawOne(random, free(cast, kept, newest)), former };
}

/** A fish the visitor found (docs/adr/0043-search-by-link.md), or the owner's as its visit starts, joins a cast it is
 * not in: on the middle plane, where it is seen best, as a linked fish does; marked the newest only by the list. A full
 * cast makes room as an arrival does (free); when nobody may leave, the cast holds one more. */
export function bringing(
    cast: readonly Member[],
    fish: Dressed,
    size: number,
    kept: readonly (string | undefined)[],
    random: () => number
): { coming: Member; leaving: Member | undefined } {
    const coming = stranger(fish, random);
    if (cast.length < size) return { coming, leaving: undefined };
    return { coming, leaving: drawOne(random, free(cast, kept)) };
}

/** One fish out, one in: a member other than the own fish, the owner's, the newest and those `kept` (held, its card
 * open, or linked) leaves, and a fish of the pool that does not swim yet takes its plane. Undefined when nobody waits,
 * or nobody may leave. */
export function nextSwap(
    cast: readonly Member[],
    pool: readonly Fish[],
    kept: readonly (string | undefined)[],
    random: () => number
): { leaving: Member; coming: Member } | undefined {
    const leaving = drawOne(random, free(cast, kept));
    const fish = drawWaiting(cast, pool, random);
    if (!leaving || !fish) return undefined;
    return { leaving, coming: drawn(fish, leaving.depth, random) };
}

/** A fish of the pool that does not swim yet, on a plane of its own: in the place of the owner's as that one goes,
 * which swam in the middle, or of one that swims no more, or where the tank has room. Undefined when nobody waits. */
export function relief(cast: readonly Member[], pool: readonly Fish[], random: () => number): Member | undefined {
    const fish = drawWaiting(cast, pool, random);
    return fish && drawn(fish, drawDepth(random), random);
}

/** A fish of the pool that does not swim yet; never the owner's, which comes at times of its own. */
function drawWaiting(cast: readonly Member[], pool: readonly Fish[], random: () => number): Fish | undefined {
    const swimming = new Set(cast.map((member) => member.fish.id));
    return drawOne(
        random,
        pool.filter((fish) => !swimming.has(fish.id) && !isOwners(fish))
    );
}

/** A list's first number and its last, the owner's fish aside, which the server adds to any list. A list that is not
 * full holds every fish that swims: it goes from 0. */
export function span(list: readonly Fish[]): { from: number; to: number } {
    const numbers = list.filter((fish) => !isOwners(fish)).map(({ number }) => number);
    return { from: numbers.length < LIST_SIZE ? 0 : Math.min(...numbers), to: Math.max(...numbers, 0) };
}

/** What the page knows as a newer list comes: the highest number a list has held (`heardTo`), the fish made since that
 * wait to come in (`made`), those that must not (`barred`), and those that stay for now (`staying`): the visitor looks
 * at them, or they are still coming in. */
interface Known {
    heardTo: number;
    made: readonly Fish[];
    barred: ReadonlySet<string>;
    staying: readonly (string | undefined)[];
}

/** What a newer list changes (docs/adr/0074-new-fish-come-in-as-they-are-made.md): the members to send out, the
 * newest until now and from now on, if it changes, and the fish to let in one by one, the oldest first, `most` of them
 * at most. */
export function newsOf(
    cast: readonly Member[],
    list: readonly Fish[],
    { heardTo, made, barred, staying }: Known,
    most: number
): { gone: Member[]; former: Member | undefined; newest: Fish | undefined; made: Fish[] } {
    const { from } = span(list);
    const listed = new Map(list.map((fish) => [fish.id, fish]));
    const swims = (id: string) => cast.some(({ fish }) => fish.id === id);
    // Its number swapped with the owner's (`moderate -- swap`), it is drawn another way from now on: it goes, and
    // comes back as it is now. One the list lacks gave that number up if the list holds another under it
    const taken = list.some(isOwners);
    const swapped = (fish: Fish) => {
        const now = listed.get(fish.id);
        return now ? isOwners(now) !== isOwners(fish) : taken && isOwners(fish);
    };
    // Neither older than this list goes nor newer than the ones before it, which it may miss: it swims no more. The
    // visitor's own fish is theirs to take out (own.ts)
    const missing = ({ id, number }: Fish) => number >= from && number <= heardTo && !listed.has(id);
    const gone = cast.filter(
        ({ own, fish }) => !own && !staying.includes(fish.id) && (swapped(fish) || (!isOwners(fish) && missing(fish)))
    );
    // The newest from now on: the list's first, unless one newer than the list swims; never the visitor's own that
    // reports hide, which an older list may still hold. Swimming, it is marked; else it comes in as the fish made
    // since do
    const former = cast.find((member) => member.newest && !gone.includes(member));
    const hidden = cast.find((member) => member.hidden)?.fish.id;
    const first = list.find(
        (fish) => !isOwners(fish) && fish.id !== hidden && (swims(fish.id) || !barred.has(fish.id))
    );
    const newest = first && isNewer(first, former?.fish) ? first : undefined;
    const comes = ({ id, number }: Fish) => !swims(id) && (number > heardTo || id === newest?.id);
    const waiting = list
        .filter((fish) => !barred.has(fish.id) && (comes(fish) || made.some(({ id }) => id === fish.id)))
        .slice(0, most)
        .toReversed();
    return { gone, former, newest, made: waiting };
}
