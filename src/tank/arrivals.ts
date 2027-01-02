// How fish come into the water and leave it (docs/adr/0035-three-ways-into-the-water.md,
// docs/adr/0036-the-page-arrives-from-above-the-water.md): the plans drawn (launch.ts, descent.ts, exits.ts) made into
// the world's ways (sim.ts Launch, Exit), in the open water under the words. The visitor's own fish let go from the
// maker; the first cast as the page arrives; a fish swapped in or out after.
import { fishOf } from '../../shared/api.ts';
import type { Me } from '../../shared/api.ts';
import type { Fish } from '../../shared/fish.ts';
import { OUT_BEYOND } from './screen/bounds.ts';
import { MIDDLE } from './world/school/cast.ts';
import type { Dressed, Member } from './world/school/cast.ts';
import { planEntries, planEntry } from './world/ways/descent.ts';
import type { Entry, First } from './world/ways/descent.ts';
import type { Descent } from './draw/arrival/descent-view.ts';
import { planExit } from './world/ways/exits.ts';
import { endSpeed, planLaunch, swimFrames } from './world/ways/launch.ts';
import type { Flight } from './world/ways/launch.ts';
import type { LetGo } from './maker/let-go.ts';
import type { Parallax } from './draw/parallax.ts';
import { personalityOf } from './world/personality.ts';
import { fishSize, lineWidth, nameOverhang } from './draw/fish/fish-sizes.ts';
import type { Coming, Entrance, Ways } from './world/school/comings.ts';
import { cruiseOf, sideTime } from './world/sim.ts';
import { clamp } from './world/geometry.ts';
import type { Launch, Swimmer, World } from './world/sim.ts';

/** In past the wall on `side`, its line's middle at `middle`, facing the tank: as far out as nothing of it shows, and
 * `extra` more (the name under it), `after` seconds of its swim further. */
function fromSide(side: 'left' | 'right', middle: number, extra: number, after: number): Launch {
    const facing = side === 'left' ? 'right' : 'left';
    return { way: 'in', middle, facing, beyond: OUT_BEYOND + extra, after };
}

/** A dive from the surface as drawn, down to its line's middle at `middle`. */
function fromDive(
    {
        facing,
        across,
        took,
        nose,
        bubbles
    }: { facing: Swimmer['facing']; across: number; took: number; nose: number; bubbles: number },
    middle: number
): Launch {
    return { way: 'dive', middle, facing, across, took, nose, bubbles };
}

/** What the fish's ways read: the world, the words over the water, the planes' drift, and the page's arrival, if it
 * plays. */
interface ArrivalsFrom {
    world: World;
    words: HTMLElement;
    parallax: Parallax;
    descent: Pick<Descent, 'plungeIn' | 'sky' | 'cast'> | undefined;
}

export interface Arrivals {
    /** The visitor's fish let go from the maker: how it goes into the water, once the pane lets it. */
    launch(fish: Fish, letGo: LetGo): Promise<Launch>;
    /** How the first cast comes in as the page arrives; undefined, not arriving, it is there at once. */
    entrance(me: Me | undefined, bringing: Fish | undefined, castSize: number): Entrance | undefined;
    /** How a fish swapped in comes, and one swapped out goes, once the first cast is in. */
    ways: Ways;
}

export function createArrivals({ world, words, parallax, descent }: ArrivalsFrom): Arrivals {
    // The open water under the calm pool behind the words (.intro::before), which veils what swims under it, for a fish
    // at this depth: the highest and the lowest middle of its line there, its bob kept out of the pool and in the tank
    // (world/sim/place.ts), and one `height` in between, 0 to 1; the lowest of all where the words leave none. From the
    // layout, so the words' way down as the page arrives (descent.css) moves none of it
    const water = (fish: Dressed, depth: Member['depth']) => {
        const { top, bottom } = world.tank;
        const tall = fishSize(depth);
        const bob = personalityOf(fish).swim.path.reach;
        const pool =
            words.offsetTop + words.offsetHeight - Number.parseFloat(getComputedStyle(words, '::before').bottom);
        const low = bottom - bob + tall / 2;
        const high = Math.min(Math.max(pool, top) + bob + tall / 2, low);
        return { high, low, at: (height: number) => high + height * (low - high) };
    };
    // The visitor's fish let go from the maker goes into the water its way, drawn (launch.ts), in the open water under
    // the words: the visitor's own fish must be seen.
    // Past a wall, it comes in at once, as the pane fades; diving, once it has faded; swimming off, where the preview
    // swam to once there, as fast, its plane's drift aside. Reads the page as the fish is let go
    const launch = (fish: Fish, letGo: LetGo): Promise<Launch> => {
        // From the page's random, not the world's (the ways below): a test picks the way with seedRandom
        // (tank-maker.spec.ts), the clips with their hold
        const plan = planLaunch(Math.random);
        const { left, right } = world.tank;
        const tall = fishSize(MIDDLE);
        const personality = personalityOf(fish);
        const { high, low, at } = water(fish, MIDDLE);
        if (plan.way === 'in') {
            void letGo.fade();
            const extra = nameOverhang({ fish, depth: MIDDLE, own: true });
            return Promise.resolve(fromSide(plan.side, at(plan.height), extra, plan.after));
        }
        if (plan.way === 'dive') return letGo.fade().then(() => fromDive(plan, at(plan.height)));
        // From the preview's nose as far as the fish's cruise takes it from rest in the swim's time, the wall allowing;
        // down by its drift, in the water still; to the fish's size. The walls and the water are the world's, the
        // preview where it shows, the fish's plane drifted with the pointer
        const { box, facing } = letGo;
        const way = facing === 'right' ? 1 : -1;
        const drifted = parallax.shift(MIDDLE);
        const nose = facing === 'right' ? box.right : box.left;
        const middle = box.y + box.height / 2;
        const inWorld = { nose: nose - drifted.x, middle: middle - drifted.y };
        const room = Math.max(facing === 'right' ? right - inWorld.nose : inWorld.nose - left, 0);
        const flight: Flight = {
            along: Math.min((cruiseOf(personality, MIDDLE) * plan.took) / 2, room),
            drop: clamp(inWorld.middle + plan.drift * tall, high, low) - inWorld.middle,
            scale: lineWidth(fish, MIDDLE) / letGo.width,
            took: plan.took,
            tilt: personality.swim.tilt
        };
        // Where the preview is by then, coasting on as fast as it ended
        return letGo.swimOff(swimFrames(flight, facing), plan.took, plan.took * plan.wait).then((coasted) => {
            const moved = parallax.shift(MIDDLE);
            return {
                way: 'at',
                middle: middle + flight.drop - moved.y,
                facing,
                nose: nose + way * (flight.along + endSpeed(flight) * coasted) - moved.x,
                speed: endSpeed(flight)
            };
        });
    };
    // How a fish of the first cast comes in, its entry drawn (descent.ts), as the world has it: its time from now, as
    // long after the camera breaks the surface; a fall from as high in the sky as it shows. Measured as the school
    // starts: a resize in the seconds before it comes in moves its lane, as for any fish
    const entryFor = (member: Member, entry: Entry, plunge: number): Coming => {
        const at = world.t + plunge + entry.after;
        if (entry.way === 'appear') return { at };
        const { fish, depth } = member;
        const middle = water(fish, depth).at(entry.height);
        // Its name under it too, if it swims with one
        if (entry.way === 'side')
            return {
                at: world.t,
                from: fromSide(entry.side, middle, nameOverhang(member), plunge + entry.after)
            };
        const { facing, across, took, nose } = entry;
        if (entry.way === 'rise') return { at, from: { way: 'rise', middle, facing, across, took, nose } };
        const { bubbles, fell } = entry;
        // Due to fall already as the list comes: as long from now instead, or all those late would fall together
        const falling = Math.abs(plunge + entry.after - fell);
        // The camera at rest under the water by then, the sky out of sight: a dive from the surface, once the camera
        // is under it
        const skyLeft = descent?.sky(falling) ?? 0;
        if (skyLeft === 0) return { at: world.t + plunge + Math.abs(entry.after), from: fromDive(entry, middle) };
        const height = entry.above * skyLeft;
        return {
            at: world.t + falling,
            from: { way: 'fall', middle, facing, across, took, nose, bubbles, height, fell }
        };
    };
    // The first cast comes in as the page arrives, the visitor's own fish first, and so after it too, for a list late
    // to come; landed by the visitor, or not arriving at all, it is there at once
    const entrance = (me: Me | undefined, bringing: Fish | undefined, castSize: number): Entrance | undefined => {
        const plunge = descent?.plungeIn();
        if (!descent || plunge === undefined) return undefined;
        const mine = fishOf(me);
        // The linked fish first, the visitor's own after it, each alone (firstCast's order); one fish if they are one
        const first: First[] = [
            ...(bringing ? ['linked' as const] : []),
            ...(mine && mine.id !== bringing?.id ? ['own' as const] : [])
        ];
        // From the page's random, as the made fish's way: a test picks the first cast's ways with seedRandom
        // (tank-descent.spec.ts)
        const entries = planEntries(Math.random, castSize, descent.cast, first);
        return (member, index) => {
            const entry = entries[index];
            return entry && entryFor(member, entry, plunge);
        };
    };
    // Once the first cast is in, a fish swapped in comes one of its ways, the camera long at rest under the water: a
    // fall from the sky is a dive from the surface. One swapped out goes out its way (exits.ts), past a wall as far out
    // as one coming in starts. Both drawn from the world's sequence, as the swap itself: from Math.random, which the
    // floor and the decor draw from as often as the engine lays them out, the same seed would play another tank on
    // another engine
    const ways: Ways = {
        highest: ({ fish, depth }) => water(fish, depth).high,
        coming: (member, first) => entryFor(member, planEntry(world.random, first), 0),
        leaving: (swimmer, member) => {
            const beyond = OUT_BEYOND + nameOverhang(member);
            return planExit(world.random, sideTime(world.tank, swimmer, beyond), beyond);
        }
    };
    return { launch, entrance, ways };
}
