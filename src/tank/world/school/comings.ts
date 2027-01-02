// How fish come into the world and leave it, drawn or not (docs/design/who-swims.md, "Ways in and out"): each in its own way
// (Ways) or fading where it swims, out of the world and the page once gone. Who comes and who leaves is the school's to
// say (school.ts). Pure: no page.
import { isNamed } from './cast.ts';
import type { Member } from './cast.ts';
import { within } from '../chance.ts';
import type { First } from '../ways/descent.ts';
import type { FishDrawer } from './fish-drawer.ts';
import { addFish, isOut, leaveBy, removeFish, swimmerOf } from '../sim.ts';
import type { Exit, Launch, Swimmer, World } from '../sim.ts';

/** Seconds a fish takes to fade in or out, drawn for each fade. */
export const FADE = [0.9, 1.5] as const;
/** Seconds a fish leaving past a wall has to be out: past them (a tank grown wider meanwhile), it fades where it is. */
export const OUT_MOST = 25;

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
    highest(member: Member): number;
    coming(member: Member, first?: First): Coming;
    leaving(swimmer: Swimmer, member: Member): Exit;
}

/** A fish fading in or out where it swims, since when (the world's time) and over how many seconds; or leaving past a
 * wall, whole until it is out. */
type Fade =
    { kind: 'fade'; since: number; leaving: boolean; took: number } | { kind: 'out'; since: number; leaving: true };

/** Whether a fish let in this way comes whole: past a wall, from a point or from the sky, it is seen coming; out of
 * the water where it swims, from the glare of the surface or up from the floor, it fades in. */
function comesWhole(from: Launch | undefined): boolean {
    return from !== undefined && from.way !== 'dive' && from.way !== 'rise';
}

/** The fish on their way in or out. */
export interface Comings {
    /** This fish joins the world at once: seen coming `from` its way, or fading in where it swims. */
    comeIn(member: Member, from?: Launch): void;
    /** This fish, swapped or brought in, comes its way when its time comes, or fades in where it swims; `first` if it
     * must be in sight soon. */
    enter(member: Member, first?: First): void;
    /** This fish, out of the cast already, goes its way out or fades out where it swims: it leaves the world once
     * gone. */
    goOut(member: Member): void;
    /** This fish is out of the world and the page at once. */
    drop(id: string): void;
    /** The visitor asked for this fish by its link: it starts clear of the words. */
    seek(id: string): void;
    isLeaving(id: string): boolean;
    /** Whether this fish neither fades in nor leaves: one coming in whole, or still to come, counts too. */
    isIn(id: string): boolean;
    /** Those still fading in: sent out now, they would flash whole first. */
    fadingIn(): string[];
    /** How far this fish has faded in, 0 to 1. */
    opacity(id: string): number;
    /** Lets in those whose time has come, and takes out those that are gone: once a frame. */
    frame(): void;
    /** Every fade done at once: the leaving fish gone, the others whole, those still to come in there. */
    settle(): void;
}

/** What they start with: who swims, as the school keeps it, how the first of them come in, how fish come and go after,
 * and the fish the page's link names. */
interface Start {
    world: World;
    drawer: FishDrawer;
    cast: readonly Member[];
    entrance: Entrance | undefined;
    ways: Ways | undefined;
    linked: string | undefined;
}

export function startComings({ world, drawer, cast, entrance, ways, linked }: Start): Comings {
    const fades = new Map<string, Fade>();
    const fading = (leaving: boolean, took = within(world.random, FADE)): Fade => ({
        kind: 'fade',
        since: world.t,
        leaving,
        took
    });
    // The visitor looks for these: the fish they asked for by a link, their own, the owner's. One that starts with no
    // way in, as in a tank held still, starts clear of the words, which would hide it for good
    const asked = new Set(linked === undefined ? [] : [linked]);
    const join = (member: Member, from?: Launch) => {
        const { id, dress } = member.fish;
        const named = isNamed(member);
        const sought = named || asked.has(id);
        const highest = sought && !from ? ways?.highest(member) : undefined;
        const { depth, newest: marked } = member;
        addFish(world, { id, dress, highest, ...drawer.add(member), depth, marked, named }, from);
    };
    const comeIn = (member: Member, from?: Launch) => {
        join(member, from);
        if (!comesWhole(from)) fades.set(member.fish.id, fading(false));
    };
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
    const drop = (id: string) => {
        fades.delete(id);
        removeFish(world, id);
        drawer.remove(id);
    };
    // Whether a fish leaving past a wall is out of sight: past it, or no longer in the world
    const outOfSight = (id: string) => {
        const swimmer = swimmerOf(world, id);
        return !swimmer || isOut(world, swimmer);
    };
    const isLeaving = (id: string) => fades.get(id)?.leaving === true;

    return {
        comeIn,
        enter(member, first) {
            const comes = ways?.coming(member, first);
            if (!comes) return comeIn(member);
            entering.push({ member, ...comes });
            comeDue(false);
        },
        goOut(member) {
            const { id } = member.fish;
            const swimmer = swimmerOf(world, id);
            const exit: Exit = swimmer && ways ? ways.leaving(swimmer, member) : { way: 'fade' };
            if (swimmer) leaveBy(world, swimmer, exit);
            if (exit.way === 'side') fades.set(id, { kind: 'out', since: world.t, leaving: true });
            else fades.set(id, exit.way === 'fade' ? fading(true) : fading(true, exit.took));
        },
        drop,
        seek: (id) => void asked.add(id),
        isLeaving,
        isIn: (id) => !fades.has(id),
        fadingIn: () => [...fades.keys()].filter((id) => !isLeaving(id)),
        opacity(id) {
            const fade = fades.get(id);
            if (fade?.kind !== 'fade') return 1;
            const done = Math.min(1, (world.t - fade.since) / fade.took);
            return fade.leaving ? 1 - done : done;
        },
        frame() {
            comeDue(false);
            for (const [id, fade] of fades) {
                const gone = fade.kind === 'out' && outOfSight(id);
                // Still in sight OUT_MOST seconds after it started out past a wall, it fades where it is
                if (fade.kind === 'out' && !gone && world.t - fade.since >= OUT_MOST) fades.set(id, fading(true));
                if (fade.kind === 'fade' ? world.t - fade.since < fade.took : !gone) continue;
                if (fade.leaving) drop(id);
                else fades.delete(id);
            }
        },
        settle() {
            comeDue(true);
            for (const [id, fade] of fades) if (fade.leaving) drop(id);
            fades.clear();
        }
    };
}
