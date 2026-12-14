// Who swims (docs/adr/0018-tank-engine.md): the visitor's own fish and the newest always, the others drawn from the
// latest fish the API sends (LIST_SIZE, server/rules.ts), and now and then one swapped for another. Plain data, no DOM.
import type { Me, OwnFish } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { drawOne, drawUpTo } from './chance.ts';
import type { Depth } from './sim.ts';

export interface Member {
    fish: Fish;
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

/** The visitor's own fish's plane: the middle one, where it is seen best. */
export const OWN_DEPTH: Depth = 1;

/** A drawn fish's plane: the middle one half the time, the far and the near one a quarter each. */
function drawDepth(random: () => number): Depth {
    const roll = random();
    if (roll < 0.25) return 0;
    return roll < 0.75 ? 1 : 2;
}

/** A member drawn from the pool: neither the visitor's fish nor the newest. */
function drawn(fish: Fish, depth: Depth): Member {
    return { fish, depth, own: false, newest: false, hidden: false, reported: false };
}

/** The fish that swim first. `pool` is the API's list, the highest number first; `me` the visitor's own fish as the
 * API sees it: it swims while it swims, and while reports hide it, shown to its maker alone; `linked`, the fish the
 * page's link names, if any (docs/adr/0039-a-link-to-a-fish.md). The linked fish, the own fish and the newest come
 * first, in that order, on the middle plane, so they take the middle of the tank. */
export function firstCast(pool: readonly Fish[], me: Me, size: number, random: () => number, linked?: Fish): Member[] {
    const mine = me.status === 'swimming' || me.status === 'hidden' ? me.fish : undefined;
    const hidden = me.status === 'hidden';
    // The visitor's own fish and the linked one may be newer than the list, which the edge keeps up to a minute
    // (server/rules.ts). Not the own fish hidden by reports: the list leaves it out, newer or not
    // The linked fish counts as itself: as the visitor's own when it is theirs, hidden or not
    const other = linked?.id === mine?.id ? undefined : linked;
    const newest = [pool.at(0), other, hidden ? undefined : mine].reduce<Fish | undefined>(
        (best, fish) => (fish && fish.number > (best?.number ?? -1) ? fish : best),
        undefined
    );
    const cast: Member[] = [];
    // A link to the visitor's own fish brings it as theirs, as ever
    if (linked && linked.id !== mine?.id) cast.push({ ...drawn(linked, 1), newest: linked.id === newest?.id });
    if (mine)
        cast.push({ fish: mine, depth: OWN_DEPTH, own: true, newest: mine.id === newest?.id, hidden, reported: false });
    if (newest && newest.id !== mine?.id && newest.id !== linked?.id) cast.push({ ...drawn(newest, 1), newest: true });
    // The rest drawn one by one, each taken out of `rest`, until the cast is full or nobody is left
    const rest = pool.filter((fish) => fish.id !== mine?.id && fish.id !== newest?.id && fish.id !== linked?.id);
    while (cast.length < size) {
        const [fish] = rest.splice(drawUpTo(random, rest.length - 1), 1);
        if (!fish) break;
        cast.push(drawn(fish, drawDepth(random)));
    }
    return cast;
}

/** The visitor's own fish joins a cast it is not in: made on this visit, or found by the cookie once another tab made
 * it. It swims first, on the middle plane, and is the newest when it is newer than the newest swimming and no report
 * hides it: that one, `former`, is then the newest no more. A full cast makes room: a member other than the newest and
 * the held one leaves; when nobody may, the cast holds one more. */
export function arrival(
    cast: readonly Member[],
    me: OwnFish,
    size: number,
    held: string | undefined,
    random: () => number
): { coming: Member; leaving: Member | undefined; former: Member | undefined } {
    const hidden = me.status === 'hidden';
    const before = cast.find((member) => member.newest);
    const newest = !hidden && me.fish.number > (before?.fish.number ?? -1);
    const coming: Member = { fish: me.fish, depth: OWN_DEPTH, own: true, newest, hidden, reported: false };
    const former = newest ? before : undefined;
    if (cast.length < size) return { coming, leaving: undefined, former };
    const free = cast.filter((member) => !member.own && (newest || !member.newest) && member.fish.id !== held);
    return { coming, leaving: drawOne(random, free), former };
}

/** One fish out, one in: a member other than the own fish, the newest and the held one (its card is open) leaves, and
 * a fish of the pool that does not swim yet takes its plane. Undefined when nobody waits, or nobody may leave. */
export function nextSwap(
    cast: readonly Member[],
    pool: readonly Fish[],
    held: string | undefined,
    random: () => number
): { leaving: Member; coming: Member } | undefined {
    const swimming = new Set(cast.map((member) => member.fish.id));
    const waiting = pool.filter((fish) => !swimming.has(fish.id));
    const free = cast.filter((member) => !member.own && !member.newest && member.fish.id !== held);
    const leaving = drawOne(random, free);
    const fish = drawOne(random, waiting);
    if (!leaving || !fish) return undefined;
    return { leaving, coming: drawn(fish, leaving.depth) };
}
