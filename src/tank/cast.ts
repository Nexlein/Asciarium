// Who swims (docs/adr/0018-tank-engine.md): the visitor's own fish and the newest always, the others drawn from the
// latest fish the API sends (LIST_SIZE, server/rules.ts), and now and then one swapped for another. Plain data, no DOM.
import type { Me } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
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
 * API sees it: it swims while it swims, and while reports hide it, shown to its maker alone. The own fish and the
 * newest come first, on the middle plane, so they take the middle of the tank. */
export function firstCast(pool: readonly Fish[], me: Me, size: number, random: () => number): Member[] {
    const mine = me.status === 'swimming' || me.status === 'hidden' ? me.fish : undefined;
    const hidden = me.status === 'hidden';
    // The visitor's own fish may be newer than the list, which the edge keeps up to a minute (server/rules.ts). Not one
    // hidden by reports: the list leaves it out, newer or not
    const newest = mine && !hidden && mine.number > (pool[0]?.number ?? -1) ? mine : pool.at(0);
    const cast: Member[] = [];
    if (mine) cast.push({ fish: mine, depth: 1, own: true, newest: mine.id === newest?.id, hidden, reported: false });
    if (newest && newest.id !== mine?.id) cast.push({ ...drawn(newest, 1), newest: true });
    // The rest drawn one by one, each taken out of `rest`, until the cast is full or nobody is left
    const rest = pool.filter((fish) => fish.id !== mine?.id && fish.id !== newest?.id);
    while (cast.length < size) {
        const [fish] = rest.splice(Math.floor(random() * rest.length), 1);
        if (!fish) break;
        cast.push(drawn(fish, drawDepth(random)));
    }
    return cast;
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
    const leaving = free[Math.floor(random() * free.length)];
    const fish = waiting[Math.floor(random() * waiting.length)];
    if (!leaving || !fish) return undefined;
    return { leaving, coming: drawn(fish, leaving.depth) };
}
