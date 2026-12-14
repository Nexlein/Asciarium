// The fish on the page (docs/design.md, "Fish on the page"): who swims (cast.ts) put into the world (sim.ts), one
// swapped now and then, the leaving one going its way out as the new one comes its way in (Ways). No DOM here: a
// FishDrawer draws.
import type { Me, OwnFish } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { arrival, firstCast, nextSwap } from './cast.ts';
import type { Member } from './cast.ts';
import { addFish, inSight, isOut, leaveBy, removeFish } from './sim.ts';
import { between } from './chance.ts';
import type { Exit, Launch, Swimmer, World } from './sim.ts';

/** How many fish swim at once: on a wide screen, on a phone. */
export const CAST_SIZE = { wide: 24, phone: 10 } as const;
/** Seconds of the world's time between two swaps, drawn between these. */
const SWAP_WAIT = { min: 15, max: 30 } as const;
/** Seconds a fish takes to fade in or out. */
export const FADE = 1.2;
/** Seconds a fish leaving past a wall has to be out: past them (a tank grown wider meanwhile), it fades where it is. */
export const OUT_MOST = 25;

/** A fish's line as drawn, in pixels. */
type Size = Pick<Swimmer, 'width' | 'height' | 'count'>;

/** What draws the fish (src/tank/render.ts). */
export interface FishDrawer {
    /** Builds a fish, and gives its size: its line's width and height in pixels, and how many characters it has. */
    add(member: Member): Size;
    remove(id: string): void;
    /** Sets a fish's font size again for this screen, and gives its size. */
    refit(id: string): Size;
    /** Places every fish; `opacity` says how far each has faded in, 0 to 1. */
    draw(fish: readonly Swimmer[], opacity: (id: string) => number): void;
}

export interface School {
    /** Who swims, in the cast's order: the fish the page's link names, the visitor's fish, the newest, then the
     * others. */
    readonly cast: readonly Member[];
    /** Swaps a fish when its time comes, unless `swapping` is false (the list of fish is open: it shows every fish
     * swimming), then draws: once a frame, after the world moved. True when the cast changed. */
    frame(swapping: boolean): boolean;
    /** Draws the fish where they are, without moving anything. */
    draw(): void;
    /** Every fish's size again, for this screen (call `resize` on the world after). */
    refit(): void;
    /** The visitor's own fish as the API now sees it, asked again during the visit: hidden by reports, it swims on,
     * marked so; removed, it leaves. True when the cast changed. */
    ownStands(status: Me['status']): boolean;
    /** This fish leaves at once and never comes back on this visit: it swims no more. True when the cast changed. */
    leave(id: string): boolean;
    /** The visitor's own fish arrives during the visit: made here, or found by the cookie once another tab made it. It
     * fades in first, on the middle plane, as a full cast's fish fades out (`arrival`, cast.ts). Swimming already as
     * anyone's, it leaves at once to come back as theirs: the own fish never swaps out, so leaving costs it nothing.
     * Let into the water `from` the maker (sim.ts), it comes in its way, whole at once; but for a dive, which fades in
     * from the glare of the surface as it goes down (comesWhole). */
    arrive(mine: OwnFish, from?: Launch): void;
    /** This fish swims on, but never comes back once a swap takes it out: the visitor reported it. */
    keepOut(id: string): void;
    /** No swap nor arrival takes this fish out, as the held one: the fish the page's link names, awaited or held for
     * the visitor even while they look at another; undefined, none. */
    keep(id: string | undefined): void;
    /** Whether this fish swims in sight: in the cast and the world, faded in, past no wall, done diving or rising. */
    inSight(id: string): boolean;
    /** Every fade done at once: the leaving fish gone, the coming ones whole, and those of the first cast still to
     * come in there at once, where they swim. For a tank held still, whose frames would never finish them. */
    settle(): void;
}

/** How the fish of the first cast come in as the page arrives (descent.ts): the `index`th of the cast joins the world
 * `at` this time of the world's, `from` its way (sim.ts), or fading in where it swims; undefined, it is there at once.
 */
export type Entrance = (member: Member, index: number) => { at: number; from?: Launch } | undefined;

/** How fish come and go during the visit (tank.ts): how a fish swapped in comes in, `at` this time of the world's,
 * `from` its way (sim.ts), or fading in where it swims; and how one swapped out leaves (exits.ts). Without them, both
 * fade where they swim. */
export interface Ways {
    coming(member: Member): { at: number; from?: Launch };
    leaving(swimmer: Swimmer): Exit;
}

/** What else a school may start with: how the first cast comes in, the fish the page's link names, and how fish come
 * and go after. */
export interface SchoolOptions {
    entrance?: Entrance;
    linked?: Fish;
    ways?: Ways;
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
    { entrance, linked, ways }: SchoolOptions = {}
): School {
    // The fish a swap may bring in: the latest, less those that must not come back
    const pool = [...latest];
    const cast = firstCast(pool, me, size, world.random, linked);
    // Fish fading, in or out, since when (the world's time) and for how long; one leaving past a wall stays whole, and
    // goes once it is out (frame)
    const fades = new Map<string, { since: number; leaving: boolean; took: number }>();
    const join = (member: Member, from?: Launch) =>
        addFish(world, { id: member.fish.id, ...drawer.add(member), depth: member.depth, marked: member.newest }, from);
    // A fish fading in joins the world at once; one fading out leaves it once faded (frame, settle)
    const fadeIn = (member: Member, from?: Launch) => {
        join(member, from);
        fades.set(member.fish.id, { since: world.t, leaving: false, took: FADE });
    };
    const comeIn = (member: Member, from?: Launch) => (comesWhole(from) ? join(member, from) : fadeIn(member, from));
    // The first cast's fish still to come in, and when; one that left the cast before its time never does
    const entering = cast.flatMap((member, index) => {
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
    // A fish swapped in comes its way, or fades in where it swims
    const enter = (member: Member) => {
        const comes = ways?.coming(member);
        if (!comes) return fadeIn(member);
        entering.push({ member, ...comes });
        comeDue(false);
    };
    // A fish swapped out goes its way, or fades out where it swims: out of the cast already, it leaves the world once
    // gone
    const goOut = (member: Member) => {
        const { id } = member.fish;
        const swimmer = world.fish.find((fish) => fish.id === id);
        const exit: Exit = swimmer && ways ? ways.leaving(swimmer) : { way: 'fade' };
        leaveBy(world, id, exit);
        const took = exit.way === 'side' ? Infinity : exit.way === 'fade' ? FADE : exit.took;
        fades.set(id, { since: world.t, leaving: true, took });
    };
    // Out of the world and the page
    const drop = (id: string) => {
        removeFish(world, id);
        drawer.remove(id);
    };
    let swapAt = world.t + between(world.random, SWAP_WAIT.min, SWAP_WAIT.max);
    let kept: string | undefined;

    const opacity = (id: string) => {
        const fade = fades.get(id);
        if (!fade) return 1;
        const done = Math.min(1, (world.t - fade.since) / fade.took);
        return fade.leaving ? 1 - done : done;
    };
    // Whether a fade is over: a fish leaving past a wall is out, or has had OUT_MOST seconds, then fades where it is
    const over = (id: string, fade: { since: number; leaving: boolean; took: number }) => {
        if (fade.took !== Infinity) return world.t - fade.since >= fade.took;
        const swimmer = world.fish.find((fish) => fish.id === id);
        if (!swimmer || isOut(world, swimmer)) return true;
        if (world.t - fade.since >= OUT_MOST) fades.set(id, { since: world.t, leaving: true, took: FADE });
        return false;
    };
    const draw = () => drawer.draw(world.fish, opacity);
    const keepOut = (id: string) => {
        const index = pool.findIndex((fish) => fish.id === id);
        if (index >= 0) pool.splice(index, 1);
    };
    // Out of the cast, the world and the page at once, not faded out: no frame runs while the tank is held still
    const leave = (id: string) => {
        keepOut(id);
        const index = cast.findIndex((member) => member.fish.id === id);
        // Swapped out, it swims on while it fades, out of the cast already: it goes at once all the same
        if (index < 0 && !fades.get(id)?.leaving) return false;
        if (index >= 0) cast.splice(index, 1);
        fades.delete(id);
        drop(id);
        return index >= 0;
    };

    return {
        cast,
        frame(swapping) {
            comeDue(false);
            let changed = false;
            for (const [id, fade] of fades) {
                if (!over(id, fade)) continue;
                fades.delete(id);
                if (fade.leaving) drop(id);
            }
            // Held off while the list is open, and the shortest wait once it closes
            if (!swapping) swapAt = Math.max(swapAt, world.t + SWAP_WAIT.min);
            else if (world.t >= swapAt) {
                swapAt = world.t + between(world.random, SWAP_WAIT.min, SWAP_WAIT.max);
                // A fish fading out swims still: a swap may bring it back once it is gone, not before
                const waiting = pool.filter(({ id }) => !fades.get(id)?.leaving);
                const swap = nextSwap(cast, waiting, [world.held, kept], world.random);
                if (swap) {
                    cast[cast.indexOf(swap.leaving)] = swap.coming;
                    goOut(swap.leaving);
                    enter(swap.coming);
                    changed = true;
                }
            }
            draw();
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
            leave(mine.fish.id);
            const { coming, leaving, former } = arrival(cast, mine, size, [world.held, kept], world.random);
            if (former) {
                former.newest = false;
                const swimmer = world.fish.find(({ id }) => id === former.fish.id);
                if (swimmer) swimmer.marked = false;
            }
            if (leaving) {
                cast.splice(cast.indexOf(leaving), 1);
                goOut(leaving);
            }
            cast.unshift(coming);
            comeIn(coming, from);
        },
        keepOut,
        keep(id) {
            kept = id;
        },
        inSight(id) {
            const swimmer = world.fish.find((fish) => fish.id === id);
            return !!swimmer && !fades.has(id) && cast.some(({ fish }) => fish.id === id) && inSight(world, swimmer);
        },
        settle() {
            comeDue(true);
            for (const [id, fade] of fades) if (fade.leaving) drop(id);
            fades.clear();
            draw();
        }
    };
}
