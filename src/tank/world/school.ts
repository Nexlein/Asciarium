// The fish on the page (docs/design.md, "Fish on the page"): who swims (cast.ts) put into the world (sim.ts), one
// swapped now and then, the leaving one going its way out as the new one comes its way in (Ways). No DOM here: a
// FishDrawer draws.
import { LIST_SIZE } from '../../../shared/api.ts';
import type { Me, OwnFish } from '../../../shared/api.ts';
import type { Fish } from '../../../shared/fish.ts';
import { isOwners } from '../../../shared/owner.ts';
import { arrival, bringing, firstCast, joining, nextSwap, relief, stranger } from './cast.ts';
import type { Member } from './cast.ts';
import type { First } from './descent.ts';
import { addFish, inSight, isOut, leaveBy, removeFish } from './sim.ts';
import { within } from './chance.ts';
import type { Exit, Launch, Swimmer, World } from './sim.ts';

/** How many fish swim at once: on a wide screen, on a phone either way up (device() in src/tank/screen.ts). */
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
/** Seconds a fish takes to fade in or out, drawn for each fade. */
export const FADE = [0.9, 1.5] as const;
/** Seconds a fish leaving past a wall has to be out: past them (a tank grown wider meanwhile), it fades where it is. */
export const OUT_MOST = 25;

/** A fish's line as drawn, in pixels. */
type Size = Pick<Swimmer, 'width' | 'height' | 'count' | 'head'>;

/** What draws the fish (src/tank/draw/render.ts). */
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
     * another in their place, but for one the visitor looks at; the others take their name and links as they are now.
     * The list's first is the newest, and comes in too if it does not swim. Swaps draw from it from now on. True when
     * the cast changed. */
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
     * fades in from the glare of the surface as it goes down (comesWhole). */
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

/** How a fish comes in: it joins the world `at` this time of the world's, `from` its way (sim/entering.ts), or fading
 * in where it swims. */
export interface Coming {
    at: number;
    from?: Launch;
}

/** How the fish of the first cast come in as the page arrives (descent.ts), the `index`th of the cast; undefined, it is
 * there at once. */
export type Entrance = (member: Member, index: number) => Coming | undefined;

/** How fish come and go during the visit (arrivals.ts): how a fish swapped or brought in comes in, `first` if it must
 * be in sight soon (descent.ts), and how one swapped out leaves (exits.ts). Without them, both fade where they swim,
 * and none keeps clear of the words. */
export interface Ways {
    /** How high the middle of this fish's line may be to start clear of the words, in pixels down the tank. */
    open(member: Member): number;
    coming(member: Member, first?: First): Coming;
    leaving(swimmer: Swimmer, member: Member): Exit;
}

/** A fish fading in or out where it swims, since when (the world's time) and over how many seconds; or leaving past a
 * wall, whole until it is out. */
type Fade =
    { kind: 'fade'; since: number; leaving: boolean; took: number } | { kind: 'out'; since: number; leaving: true };

/** What else a school may start with: how the first cast comes in, the fish the page's link names, and how fish come
 * and go after. `ownersFrom`, how many seconds from now the first wait of the owner's fish starts (VISITS); undefined,
 * it is there with the first cast, as in a tank held still, whose frames would never let it in. */
export interface SchoolOptions {
    entrance?: Entrance;
    linked?: Fish;
    ways?: Ways;
    ownersFrom?: number | undefined;
}

/** A list's first number and its last, the owner's fish aside, which the server adds to any list. A list that is not
 * full holds every fish that swims: it goes from 0. */
function span(list: readonly Fish[]): { from: number; to: number } {
    const numbers = list.filter((fish) => !isOwners(fish)).map(({ number }) => number);
    return { from: numbers.length < LIST_SIZE ? 0 : Math.min(...numbers), to: Math.max(...numbers, 0) };
}

/** Whether a fish let in this way comes whole: past a wall, from a point or from the sky, it is seen coming; out of
 * the water where it swims, from the glare of the surface or up from the floor, it fades in. */
function comesWhole(from: Launch | undefined): boolean {
    return from !== undefined && from.way !== 'dive' && from.way !== 'rise';
}

export function startSchool(
    world: World,
    drawer: FishDrawer,
    latest: readonly Fish[],
    me: Me,
    size: number,
    { entrance, linked, ways, ownersFrom }: SchoolOptions = {}
): School {
    // The fish a swap may bring in: the latest, less those that must not come back (`barred`)
    let pool = [...latest];
    const barred = new Set<string>();
    // The highest number a list has held, and the fish made since, the oldest first: they wait to come in (welcome)
    let highest = span(latest).to;
    let made: Fish[] = [];
    // The owner's fish comes later, on its own, but where no other swims
    const others = ownersFrom === undefined ? [] : pool.filter((fish) => !isOwners(fish));
    const cast = firstCast(others.length > 0 ? others : pool, me, size, world.random, linked);
    // Fish coming in or leaving, by their ids
    const fades = new Map<string, Fade>();
    const fading = (leaving: boolean, took = within(world.random, FADE)): Fade => ({
        kind: 'fade',
        since: world.t,
        leaving,
        took
    });
    // The visitor looks for these: the fish they asked for by a link, their own, the owner's. One that starts with no
    // way in, as in a tank held still, starts clear of the words, which would hide it for good
    const asked = new Set(linked && [linked.id]);
    const join = (member: Member, from?: Launch) => {
        const { id, dress } = member.fish;
        const sought = member.own || isOwners(member.fish) || asked.has(id);
        const below = sought && !from ? ways?.open(member) : undefined;
        addFish(world, { id, dress, below, ...drawer.add(member), depth: member.depth, marked: member.newest }, from);
    };
    // A fish fading in joins the world at once; one fading out leaves it once faded (frame, settle)
    const fadeIn = (member: Member, from?: Launch) => {
        join(member, from);
        fades.set(member.fish.id, fading(false));
    };
    const comeIn = (member: Member, from?: Launch) => (comesWhole(from) ? join(member, from) : fadeIn(member, from));
    // The fish still to come in, and when: of the first cast, or swapped in; one that left the cast before its time
    // never does
    const entering: ({ member: Member } & Coming)[] = cast.flatMap((member, index) => {
        const comes = entrance?.(member, index);
        if (comes) return [{ member, ...comes }];
        join(member);
        return [];
    });
    const comeDue = (all: boolean) => {
        for (const due of entering.filter(({ at }) => all || world.t >= at)) {
            entering.splice(entering.indexOf(due), 1);
            if (!cast.includes(due.member)) continue;
            // All at once for a tank held still: whole, where it swims, its way in moot
            if (all) join(due.member);
            else comeIn(due.member, due.from);
        }
    };
    comeDue(false);
    // A fish swapped or brought in comes its way, or fades in where it swims
    const enter = (member: Member, first?: First) => {
        const comes = ways?.coming(member, first);
        if (!comes) return fadeIn(member);
        entering.push({ member, ...comes });
        comeDue(false);
    };
    // A fish swapped out goes its way, or fades out where it swims: out of the cast already, it leaves the world once
    // gone
    const goOut = (member: Member) => {
        const { id } = member.fish;
        const swimmer = world.fish.find((fish) => fish.id === id);
        const exit: Exit = swimmer && ways ? ways.leaving(swimmer, member) : { way: 'fade' };
        if (swimmer) leaveBy(world, swimmer, exit);
        if (exit.way === 'side') fades.set(id, { kind: 'out', since: world.t, leaving: true });
        else fades.set(id, exit.way === 'fade' ? fading(true) : fading(true, exit.took));
    };
    // Out of the world and the page
    const drop = (id: string) => {
        removeFish(world, id);
        drawer.remove(id);
    };
    // A member making room for a fish coming in first: out of the cast, on its way out
    const makeRoom = (leaving: Member | undefined) => {
        if (!leaving) return;
        cast.splice(cast.indexOf(leaving), 1);
        goOut(leaving);
    };
    let swapAt = world.t + within(world.random, SWAP_WAIT);
    let kept: string | undefined;
    // The fish the visitor looks at, which neither a swap nor a newer list takes out
    const watched = () => [world.held, kept];
    // The fish just let in (welcome), until when its name shows: Infinity until it is in sight
    const fresh = new Map<string, number>();
    // Those that make room for no other
    const spared = () => [...watched(), ...fresh.keys()];
    const owners = () => cast.find((member) => isOwners(member.fish));
    // When the owner's fish comes next, or leaves once it swims
    let ownersAt =
        world.t +
        (owners() ? within(world.random, VISITS.stay) : (ownersFrom ?? 0) + within(world.random, VISITS.first));

    const opacity = (id: string) => {
        const fade = fades.get(id);
        if (fade?.kind !== 'fade') return 1;
        const done = Math.min(1, (world.t - fade.since) / fade.took);
        return fade.leaving ? 1 - done : done;
    };
    // Whether a fish leaving past a wall is out of sight: past it, or no longer in the world
    const outOfSight = (id: string) => {
        const swimmer = world.fish.find((fish) => fish.id === id);
        return !swimmer || isOut(world, swimmer);
    };
    // Whether a fish is done coming in or leaving: its fade over, or out of sight past a wall
    const over = (id: string, fade: Fade) =>
        fade.kind === 'fade' ? world.t - fade.since >= fade.took : outOfSight(id);
    const draw = () => drawer.draw(world.fish, opacity);
    // Out of the fish a swap may bring in, for good
    const bar = (id: string) => {
        barred.add(id);
        pool = pool.filter((fish) => fish.id !== id);
        made = made.filter((fish) => fish.id !== id);
    };
    // The fish the visitor reported on this visit: marked so when their link brings one back
    const reportedIds = new Set<string>();
    // Out of the cast, the world and the page at once, not faded out: no frame runs while the tank is held still
    const leave = (id: string) => {
        bar(id);
        const index = cast.findIndex((member) => member.fish.id === id);
        // Swapped out, it swims on while it fades, out of the cast already: it goes at once all the same
        if (index < 0 && !fades.get(id)?.leaving) return false;
        if (index >= 0) cast.splice(index, 1);
        fades.delete(id);
        drop(id);
        return index >= 0;
    };

    // The fish that may come in: one fading out swims still, and may come back once it is gone, not before; one just
    // made comes in its own time (welcome)
    const waiting = () => pool.filter(({ id }) => !fades.get(id)?.leaving && !made.some((fish) => fish.id === id));
    // One fish out for another, which swims from now on or once its way in ends
    const swapFor = (leaving: Member, coming: Member) => {
        cast[cast.indexOf(leaving)] = coming;
        goOut(leaving);
        enter(coming);
    };
    // The owner's fish in or out as its time comes: out only when another waits for its place, and neither while the
    // visitor looks at it nor where it is their own: it stays on; in by a way in sight soon, as a full cast makes room.
    // True when the cast changed
    const ownersVisit = (): boolean => {
        const swimming = owners();
        if (swimming) {
            const stays = swimming.own || watched().includes(swimming.fish.id);
            const next = stays ? undefined : relief(cast, waiting(), world.random);
            ownersAt = world.t + within(world.random, next ? VISITS.away : VISITS.stay);
            if (next) swapFor(swimming, next);
            return next !== undefined;
        }
        ownersAt = world.t + within(world.random, VISITS.stay);
        const fish = waiting().find(isOwners);
        if (!fish) return false;
        const { coming, leaving } = bringing(cast, fish, size, spared(), world.random);
        makeRoom(leaving);
        cast.push(coming);
        enter(coming, 'own');
        return true;
    };

    // When the next fish made meanwhile comes in
    let madeAt = 0;
    const swims = (id: string) => cast.some(({ fish }) => fish.id === id);
    const sees = (id: string) => {
        const swimmer = world.fish.find((fish) => fish.id === id);
        return !!swimmer && !fades.has(id) && swims(id) && inSight(world, swimmer);
    };
    // This member marked as the newest, in the world too, or no more
    const mark = (member: Member | undefined, newest: boolean) => {
        if (!member) return;
        member.newest = newest;
        const swimmer = world.fish.find(({ id }) => id === member.fish.id);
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
        const fish = made.shift();
        // Swimming already, or still on its way out: found by its link meanwhile, then swapped out
        if (!fish || swims(fish.id) || fades.get(fish.id)?.leaving) return false;
        const { coming, leaving, former } = joining(cast, stranger(fish, world.random), size, spared(), world.random);
        mark(former, false);
        makeRoom(leaving);
        putNewest(coming);
        enter(coming);
        fresh.set(fish.id, Infinity);
        return true;
    };

    // One fish out for another, or one more where the tank has room: a fish made or shown again since the page came.
    // True when the cast changed
    const swap = (): boolean => {
        const more = cast.length < size ? relief(cast, waiting(), world.random) : undefined;
        if (more) {
            cast.push(more);
            enter(more);
            return true;
        }
        const drawn = nextSwap(cast, waiting(), spared(), world.random);
        if (drawn) swapFor(drawn.leaving, drawn.coming);
        return drawn !== undefined;
    };

    return {
        cast,
        hear(list) {
            const { from, to } = span(list);
            const listed = new Map(list.map((fish) => [fish.id, fish]));
            pool = list.filter(({ id }) => !barred.has(id));
            // Its links or its name may have changed; the visitor's own fish is theirs to change here (own.ts)
            for (const member of cast) {
                const { dress, ...before } = member.fish;
                const fish = member.own ? undefined : listed.get(before.id);
                if (fish && JSON.stringify(fish) !== JSON.stringify(before)) member.fish = { ...fish, dress };
            }
            // Neither older than this list goes nor newer than the ones before it, which it may miss: it swims no more
            const gone = cast.filter(
                ({ own, fish }) =>
                    !own &&
                    !isOwners(fish) &&
                    fish.number >= from &&
                    fish.number <= highest &&
                    !listed.has(fish.id) &&
                    !watched().includes(fish.id)
            );
            // The newest from now on: the list's first, unless one newer than the list swims. Swimming, it is marked;
            // else it comes in as the fish made since do
            const before = cast.find((member) => member.newest && !gone.includes(member));
            const first = list.find((fish) => !isOwners(fish) && (swims(fish.id) || !barred.has(fish.id)));
            const newest = first && first.number > (before?.fish.number ?? -1) ? first : undefined;
            const comes = ({ id, number }: Fish) => !swims(id) && (number > highest || id === newest?.id);
            const waited = made.length > 0;
            made = pool.filter((fish) => comes(fish) || made.some(({ id }) => id === fish.id)).slice(0, MADE.most);
            made.reverse();
            if (!waited) madeAt = world.t + within(world.random, MADE.wait);
            highest = Math.max(highest, to);
            for (const member of gone) {
                mark(member, false);
                const next = relief(cast, waiting(), world.random);
                if (next) swapFor(member, next);
                else makeRoom(member);
            }
            const risen = cast.find(({ fish }) => fish.id === newest?.id);
            if (risen) {
                mark(before, false);
                mark(risen, true);
                cast.splice(cast.indexOf(risen), 1);
                putNewest(risen);
            }
            return gone.length > 0 || risen !== undefined;
        },
        frame(swapping) {
            comeDue(false);
            let changed = false;
            for (const [id, fade] of fades) {
                // Still in sight OUT_MOST seconds after it started out past a wall, it fades where it is
                if (fade.kind === 'out' && !outOfSight(id) && world.t - fade.since >= OUT_MOST)
                    fades.set(id, fading(true));
                if (!over(id, fade)) continue;
                fades.delete(id);
                if (fade.leaving) drop(id);
            }
            // Held off while the list is open, and the shortest wait once it closes
            if (!swapping) {
                swapAt = Math.max(swapAt, world.t + SWAP_WAIT[0]);
                ownersAt = Math.max(ownersAt, world.t + VISITS.first[0]);
            } else if (world.t >= ownersAt) changed = ownersVisit();
            else if (made.length > 0 && world.t >= madeAt) changed = welcome();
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
            for (const fish of world.fish) Object.assign(fish, drawer.refit(fish.id));
        },
        ownStands(status) {
            const member = cast.find((swimming) => swimming.own);
            if (!member) return false;
            if (status === 'hidden') member.hidden = true;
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
            comeIn(coming, from);
        },
        bring(fish) {
            const swimming = cast.find((member) => member.fish.id === fish.id);
            if (swimming) return swimming;
            if (fades.get(fish.id)?.leaving) {
                fades.delete(fish.id);
                drop(fish.id);
            }
            const { coming, leaving } = bringing(cast, fish, size, spared(), world.random);
            coming.reported = reportedIds.has(fish.id);
            asked.add(fish.id);
            makeRoom(leaving);
            cast.unshift(coming);
            enter(coming, 'linked');
            // Found by the visitor, the owner's fish stays as long as when it comes by itself
            if (isOwners(fish)) ownersAt = world.t + within(world.random, VISITS.stay);
            return coming;
        },
        keepOut(id) {
            reportedIds.add(id);
            bar(id);
        },
        reported: (id) => reportedIds.has(id),
        keep(id) {
            kept = id;
        },
        inSight: sees,
        settle(still) {
            comeDue(true);
            if (still) for (const fish of world.fish) fish.fanfare = 0;
            for (const [id, fade] of fades) if (fade.leaving) drop(id);
            fades.clear();
            draw();
        }
    };
}
