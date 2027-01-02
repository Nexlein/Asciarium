// The fish on the page (docs/design/who-swims.md, "Fish on the page"): who swims (cast.ts) put into the world (sim.ts), one
// swapped now and then for one that waits (waiting.ts), the leaving one going its way out as the new one comes its way
// in (comings.ts). No DOM here: a FishDrawer draws.
import type { Me, OwnFish } from '../../../../shared/api.ts';
import type { Fish } from '../../../../shared/fish.ts';
import { isOwners } from '../../../../shared/owner.ts';
import { arrival, bringing, firstCast, joining, nextSwap, relief, stranger } from './cast.ts';
import type { Member } from './cast.ts';
import { within } from '../chance.ts';
import { startComings } from './comings.ts';
import type { Entrance, Ways } from './comings.ts';
import type { FishDrawer } from './fish-drawer.ts';
import { inSight, swimmerOf } from '../sim.ts';
import type { Launch, World } from '../sim.ts';
import { startWaiting } from './waiting.ts';

/** How many fish swim at once: on a wide screen, on a phone either way up (device() in src/tank/screen/screen.ts). */
export const CAST_SIZE = { wide: 24, phone: 10 } as const;
/** Seconds of the world's time between two swaps, drawn between these. */
export const SWAP_WAIT = [15, 30] as const;
/** Seconds of the world's time the owner's fish takes before it first comes, then stays, then is away, each drawn
 * between these ([ADR 0068](../../../docs/adr/0068-the-owner-s-fish.md)): soon enough for every visitor to see it, and
 * back sooner than the others once many fish wait for a place. */
export const VISITS = { first: [5, 25], stay: [60, 120], away: [90, 240] } as const;
/** Fish made elsewhere meanwhile (School.hear): how many of them come in at most, the latest, the others waiting for a
 * swap; seconds of the world's time before each, then seconds its name shows under it, drawn between these. */
export const MADE = { most: 3, wait: [2, 9], named: [6, 10] } as const;

export interface School {
    /** Who swims, in the cast's order: the fish the page's link names, the visitor's fish, the newest, then the
     * others. */
    readonly cast: readonly Member[];
    /** Swaps a fish when its time comes, or lets one more in where the tank has room, or lets the owner's in or out
     * when its own time does, unless `swapping` is false (the list of fish is open: it shows every fish swimming), then
     * draws: once a frame, after the world moved. True when the cast changed. */
    frame(swapping: boolean): boolean;
    /** Draws the fish where they are, without moving anything. */
    draw(): void;
    /** Every fish's size again, for this screen (call `resize` on the world after). */
    refit(): void;
    /** The list of fish asked again during the visit, the highest number first. Those made since come in one after the
     * other (MADE), each with its name for a while; those it holds no more, hidden or removed since, go their way out,
     * another in their place, and those whose number was swapped with the owner's, to come back as they are now, but
     * for one the visitor looks at or still coming in, and the visitor's own (own.ts); the others take their name and
     * links as they are now. The list's first is the newest, and comes in too if it does not swim. Swaps draw from it
     * from now on. True when the cast changed, or a name in it. */
    hear(latest: readonly Fish[]): boolean;
    /** The visitor's own fish as the API now sees it, asked again during the visit: hidden by reports, it swims on,
     * marked so; removed, it leaves. True when the cast changed. */
    ownStands(status: Me['status']): boolean;
    /** This fish leaves at once and never comes back on this visit: it swims no more. True when the cast changed. */
    leave(id: string): boolean;
    /** The visitor's own fish arrives during the visit: made here, or found by the cookie once another tab made it. It
     * fades in first, on the middle plane, as a full cast's fish leaves its way (`arrival`, cast.ts). Swimming already
     * as anyone's, it leaves at once to come back as theirs: the own fish never swaps out, so leaving costs it nothing.
     * One that was theirs before, another fish (a new cookie, from another tab), leaves at once: one fish is theirs.
     * Let into the water `from` the maker (sim/entering.ts), it comes in its way, whole at once; but for a dive, which
     * fades in from the glare of the surface as it goes down (comings.ts). */
    arrive(mine: OwnFish, from?: Launch): void;
    /** A fish the visitor found by its link comes in for them (`bringing`, cast.ts), first, its way in one that is in
     * sight soon, as a linked fish's; a full cast's fish leaves its way. Swimming already, it stays; still leaving
     * from a swap, it is gone at once, to come back. The member it swims as: kept from swaps by the caller (keep). */
    bring(fish: Fish): Member;
    /** This fish swims on, but never comes back once a swap takes it out, and brought back by its link it is marked
     * so: the visitor reported it. */
    keepOut(id: string): void;
    /** Whether the visitor reported this fish on this visit (keepOut). */
    reported(id: string): boolean;
    /** No swap nor arrival takes this fish out, as the held one: the fish the page's link names, awaited or held for
     * the visitor even while they look at another; undefined, none. */
    keep(id: string | undefined): void;
    /** Whether this fish swims in sight: in the cast and the world, faded in, past no wall, done diving or rising. */
    inSight(id: string): boolean;
    /** Every fade done at once: the leaving fish gone, the coming ones whole, and those of the first cast still to
     * come in there at once, where they swim. For a tank held `still`, whose frames would never finish them, and which
     * keeps no trail of gold for later; or one whose arrival is cut short, where the owner's fish trails on. */
    settle(still: boolean): void;
}

/** What else a school may start with: how the first cast comes in, the fish the page's link names, and how fish come
 * and go after. `ownersFrom`, how many seconds from now the first wait of the owner's fish starts (VISITS); undefined,
 * it is there with the first cast, as in a tank held still, whose frames would never let it in. */
export interface SchoolOptions {
    entrance?: Entrance;
    linked?: Fish;
    ways?: Ways;
    ownersFrom?: number | undefined;
}

export function startSchool(
    world: World,
    drawer: FishDrawer,
    latest: readonly Fish[],
    me: Me,
    size: number,
    { entrance, linked, ways, ownersFrom }: SchoolOptions = {}
): School {
    // The owner's fish comes later, on its own, but where no other swims
    const others = ownersFrom === undefined ? [] : latest.filter((fish) => !isOwners(fish));
    const cast = firstCast(others.length > 0 ? others : latest, me, size, world.random, linked);
    const comings = startComings({ world, drawer, cast, entrance, ways, linked: linked?.id });
    const waiting = startWaiting(latest, (id) => comings.isLeaving(id));
    // A member making room for a fish coming in first: out of the cast, on its way out
    const makeRoom = (leaving: Member | undefined) => {
        if (!leaving) return;
        cast.splice(cast.indexOf(leaving), 1);
        comings.goOut(leaving);
    };
    let swapAt = world.t + within(world.random, SWAP_WAIT);
    let kept: string | undefined;
    // The fish the visitor looks at, which neither a swap nor a newer list takes out
    const watched = () => [world.held, kept];
    // The fish just let in (welcome), until when its name shows: Infinity until it is in sight
    const fresh = new Map<string, number>();
    // Those that make room for no other
    const spared = () => [...watched(), ...fresh.keys(), ...comings.fadingIn()];
    const owners = () => cast.find((member) => isOwners(member.fish));
    // When the owner's fish comes next, or leaves once it swims
    let ownersAt =
        world.t +
        (owners() ? within(world.random, VISITS.stay) : (ownersFrom ?? 0) + within(world.random, VISITS.first));

    const draw = () => drawer.draw(world.fish, (id) => comings.opacity(id));
    // This fish measured again, the name under it written again
    const refit = (id: string) => {
        const swimmer = swimmerOf(world, id);
        if (swimmer) Object.assign(swimmer, drawer.refit(id));
    };
    // The fish the visitor reported on this visit: marked so when their link brings one back
    const reportedIds = new Set<string>();
    // Out of the cast, the world and the page at once, not faded out: no frame runs while the tank is held still
    const leave = (id: string) => {
        waiting.bar(id);
        const index = cast.findIndex((member) => member.fish.id === id);
        // Swapped out, it swims on while it fades, out of the cast already: it goes at once all the same
        if (index < 0 && !comings.isLeaving(id)) return false;
        if (index >= 0) cast.splice(index, 1);
        comings.drop(id);
        return index >= 0;
    };

    // One fish out for another, which swims from now on or once its way in ends
    const swapFor = (leaving: Member, coming: Member) => {
        cast[cast.indexOf(leaving)] = coming;
        comings.goOut(leaving);
        comings.enter(coming);
    };
    // The owner's fish in or out as its time comes: out only when another waits for its place, and neither while the
    // visitor looks at it nor where it is their own: it stays on; in by a way in sight soon, as a full cast makes room.
    // True when the cast changed
    const ownersVisit = (): boolean => {
        const swimming = owners();
        if (swimming) {
            const stays = swimming.own || watched().includes(swimming.fish.id);
            const next = stays ? undefined : relief(cast, waiting.others(), world.random);
            ownersAt = world.t + within(world.random, next ? VISITS.away : VISITS.stay);
            if (next) swapFor(swimming, next);
            return next !== undefined;
        }
        ownersAt = world.t + within(world.random, VISITS.stay);
        const fish = waiting.others().find(isOwners);
        // Swimming still under the number it had before (hear): the visitor's own, or one that stays until the next
        // list
        if (!fish || swims(fish.id)) return false;
        const { coming, leaving } = bringing(cast, fish, size, spared(), world.random);
        makeRoom(leaving);
        cast.push(coming);
        comings.enter(coming, 'own');
        return true;
    };

    // When the next fish made meanwhile comes in
    let madeAt = 0;
    const swims = (id: string) => cast.some(({ fish }) => fish.id === id);
    const sees = (id: string) => {
        const swimmer = swimmerOf(world, id);
        return !!swimmer && comings.isIn(id) && swims(id) && inSight(world, swimmer);
    };
    // This member marked as the newest, in the world too, or no more
    const mark = (member: Member | undefined, newest: boolean) => {
        if (!member) return;
        member.newest = newest;
        const swimmer = swimmerOf(world, member.fish.id);
        if (swimmer) swimmer.marked = newest;
    };
    // The newest's place in the cast: after the fish the page's link names and the visitor's own
    const putNewest = (member: Member) => {
        const after = cast.findIndex(({ own, fish }) => !own && fish.id !== kept);
        cast.splice(after < 0 ? cast.length : after, 0, member);
    };
    // A fish made meanwhile in, as its time comes, on the middle plane, where it is seen best. True when it came
    const welcome = (): boolean => {
        madeAt = world.t + within(world.random, MADE.wait);
        const fish = waiting.nextMade();
        // Swimming already, or still on its way out: found by its link meanwhile, then swapped out
        if (!fish || swims(fish.id) || comings.isLeaving(fish.id)) return false;
        const { coming, leaving, former } = joining(cast, stranger(fish, world.random), size, spared(), world.random);
        mark(former, false);
        makeRoom(leaving);
        putNewest(coming);
        comings.enter(coming);
        fresh.set(fish.id, Infinity);
        return true;
    };

    // One fish out for another, or one more where the tank has room: a fish made or shown again since the page came.
    // True when the cast changed
    const swap = (): boolean => {
        const more = cast.length < size ? relief(cast, waiting.others(), world.random) : undefined;
        if (more) {
            cast.push(more);
            comings.enter(more);
            return true;
        }
        const drawn = nextSwap(cast, waiting.others(), spared(), world.random);
        if (drawn) swapFor(drawn.leaving, drawn.coming);
        return drawn !== undefined;
    };

    return {
        cast,
        hear(list) {
            const listed = new Map(list.map((fish) => [fish.id, fish]));
            // Its links or its name may have changed; the visitor's own fish is theirs to change here (own.ts). One
            // that took the owner's number, or gave it up, goes below: until then it stays as it is drawn
            let renamed = false;
            for (const member of cast) {
                const { dress, ...before } = member.fish;
                const fish = member.own ? undefined : listed.get(before.id);
                if (!fish || isOwners(fish) !== isOwners(before) || JSON.stringify(fish) === JSON.stringify(before))
                    continue;
                member.fish = { ...fish, dress };
                if (fish.name === before.name) continue;
                renamed = true;
                refit(before.id);
            }
            if (!waiting.hasMade()) madeAt = world.t + within(world.random, MADE.wait);
            const news = waiting.hear(list, cast, [...watched(), ...comings.fadingIn()], MADE.most);
            for (const member of news.gone) {
                mark(member, false);
                const next = relief(cast, waiting.others(), world.random);
                if (next) swapFor(member, next);
                else makeRoom(member);
            }
            const risen = cast.find(({ fish }) => fish.id === news.newest?.id);
            if (risen) {
                mark(news.former, false);
                mark(risen, true);
                cast.splice(cast.indexOf(risen), 1);
                putNewest(risen);
            }
            return renamed || news.gone.length > 0 || risen !== undefined;
        },
        frame(swapping) {
            comings.frame();
            let changed = false;
            // Held off while the list is open, and the shortest wait once it closes
            if (!swapping) {
                swapAt = Math.max(swapAt, world.t + SWAP_WAIT[0]);
                ownersAt = Math.max(ownersAt, world.t + VISITS.first[0]);
            } else if (world.t >= ownersAt) changed = ownersVisit();
            else if (waiting.hasMade() && world.t >= madeAt) changed = welcome();
            else if (world.t >= swapAt) {
                swapAt = world.t + within(world.random, SWAP_WAIT);
                changed = swap();
            }
            draw();
            for (const [id, until] of fresh) {
                if (!swims(id) || world.t >= until) fresh.delete(id);
                else if (until === Infinity && sees(id)) {
                    const seconds = within(world.random, MADE.named);
                    drawer.introduce(id, seconds);
                    fresh.set(id, world.t + seconds);
                }
            }
            return changed;
        },
        draw,
        refit() {
            for (const { id } of world.fish) refit(id);
        },
        ownStands(status) {
            const member = cast.find((swimming) => swimming.own);
            if (!member) return false;
            if (status === 'hidden') {
                member.hidden = true;
                mark(member, false);
            }
            return status === 'removed' && leave(member.fish.id);
        },
        leave,
        arrive(mine, from) {
            for (const member of cast.filter(({ own }) => own)) leave(member.fish.id);
            leave(mine.fish.id);
            const { coming, leaving, former } = arrival(cast, mine, size, spared(), world.random);
            mark(former, false);
            makeRoom(leaving);
            cast.unshift(coming);
            comings.comeIn(coming, from);
        },
        bring(fish) {
            const swimming = cast.find((member) => member.fish.id === fish.id);
            if (swimming) return swimming;
            if (comings.isLeaving(fish.id)) comings.drop(fish.id);
            const { coming, leaving } = bringing(cast, fish, size, spared(), world.random);
            coming.reported = reportedIds.has(fish.id);
            comings.seek(fish.id);
            makeRoom(leaving);
            cast.unshift(coming);
            comings.enter(coming, 'linked');
            // Found by the visitor, the owner's fish stays as long as when it comes by itself
            if (isOwners(fish)) ownersAt = world.t + within(world.random, VISITS.stay);
            return coming;
        },
        keepOut(id) {
            reportedIds.add(id);
            waiting.bar(id);
        },
        reported: (id) => reportedIds.has(id),
        keep(id) {
            kept = id;
        },
        inSight: sees,
        settle(still) {
            comings.settle();
            if (still) for (const fish of world.fish) fish.fanfare = 0;
            draw();
        }
    };
}
