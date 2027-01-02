// What each fish has in mind (docs/adr/0080-the-fish-have-a-mind-of-their-own.md): now and then it joins others for a
// while, goes to look at something new, or rests low in the water, as its temper has it (personality.ts), and nothing
// is planned: each draws for itself, from what it sees. The owner's fish, seldom, has a court. How it goes about it is
// courses.ts's; a fright comes before (frights.ts), and a crumb (meals.ts).
import { between, drawCount, drawOne, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import { STEP, farFrom, isFree, leaveLane, middleOf, noseTo, swimmerOf, topOf } from './place.ts';
import { clamp } from '../geometry.ts';
import { sightOf, sightsIn } from './sights.ts';
import { startTurn } from './turning.ts';
import type { Aim, Mind, Sight, Swimmer, World } from './types.ts';

/** Seconds from one whim to the next, the first one once a fish has come in too. */
const WHIM = [8, 30] as const;
/** A shoal: a fish, its first one, and those that go along with it. Distances in pixels, times in seconds. */
const SHOAL = {
    /** How sociable a fish must be to swim with others: under it, a loner. */
    social: 0.4,
    /** How far it sees one to go along with, and how far from it it loses it. */
    sight: 640,
    lost: 860,
    /** How many times its own cruise that one may go. */
    faster: 2.1,
    /** How long it goes along. */
    lasts: [15, 40],
    /** How far ahead of its first one or behind it, in that one's widths. */
    beside: [0.2, 0.95],
    /** How far its place there moves ahead and back, in that one's widths, and how quickly, in radians a second. */
    sway: { far: [0.1, 0.5], rate: [0.15, 0.6] },
    /** How far over or under it for each row, in heights, and how many times that where a name shows under either. */
    row: [1.35, 1.8],
    named: 2,
    /** How long after its first one it turns round. */
    lag: [0.1, 0.8],
    /** How fast it climbs or dives at most, in pixels a second. */
    climb: [34, 58],
    /** How many a fish calls to it where it finds no shoal to join. */
    count: [2, 4],
    /** How large at most: this share of the fish that swim, or `least` if that is more. */
    share: 0.2,
    least: 4
} as const;
/** A court about the owner's fish: how often one of its whims calls one, how many come, and for how many seconds. */
const COURT = { chance: 0.05, count: [2, 4], lasts: [18, 34] } as const;
/** A look at something. Distances in pixels, times in seconds. */
const LOOK = {
    /** How far a fish sees it, and how far from it it loses it. */
    sight: 520,
    lost: 760,
    /** How long it takes to notice it, on average. */
    notice: 2.2,
    /** How near its nose comes. */
    near: [58, 110],
    /** How fast it climbs or dives at most, in pixels a second. */
    climb: [30, 62],
    /** How far over or under it those who look are for each row, in their heights. */
    row: [1.4, 2],
    /** How long it takes at most, how long it stays once there, and how long once the thing is gone or lost. */
    takes: [14, 22],
    stay: [3, 8],
    gone: [0.6, 2.4],
    /** How many look at one at once: this share of the fish that swim, or `least` if that is more. */
    share: 0.17,
    least: 2
} as const;
/** A rest: how low, 1 the bottom, how fast down to it at most, in pixels a second, at what share of its pace, for how
 * many seconds. How tired a fish is as it comes in, and as it has rested. */
const REST = {
    lane: [0.84, 1],
    climb: [13, 28],
    pace: [0.25, 0.45],
    lasts: [12, 28],
    tired: [0, 0.85],
    fresh: [0, 0.3]
} as const;
/** How far apart two rows taken are at least, in the fish's heights. */
const CLEAR = 1.2;
/** The rows about a shoal's first, and about a sight, which may be level with it too. */
const ROWS = [-2, -1, 1, 2] as const;

/** What a fish has in mind as it comes in: nothing yet. */
export function mindOf(random: Random): Mind {
    return {
        aim: undefined,
        next: within(random, WHIM),
        tired: within(random, REST.tired),
        seen: [],
        fright: undefined,
        shaken: 0
    };
}

/** How many at most: `share` of the fish that swim, or `least` if that is more. */
const mostOf = (world: World, { share, least }: { share: number; least: number }) =>
    Math.max(least, Math.round(world.fish.length * share));

/** The rows taken about a fish followed, or about a sight looked at, in pixels. */
const rowsTaken = (world: World, kind: 'follow' | 'look', id: string) =>
    world.fish.flatMap(({ mind: { aim } }) => (aim?.kind === kind && aim.id === id ? aim.below : []));

/** The fish that go along with this one. */
const followersOf = (world: World, id: string) =>
    world.fish.filter(({ mind: { aim } }) => aim?.kind === 'follow' && aim.id === id);

/** Whether it is at nothing that something else in mind would cut short: a hop, cut, would drop it in one step. */
const isReady = (fish: Swimmer) =>
    fish.eating.meal === undefined && fish.dash === 0 && !fish.turn && fish.move.now?.kind !== 'hop';

/** Whether a fish swims with others now and then: not a loner. */
const isSociable = (fish: Swimmer) => fish.personality.temper.social > SHOAL.social;

/** These fish, the nearest to this one first. */
const nearest = (fish: Swimmer, others: readonly Swimmer[]) =>
    others.toSorted((a, b) => farFrom(fish, middleOf(a)) - farFrom(fish, middleOf(b)));

/** Of these heights about something, in pixels, one drawn in the tank and clear of those taken; none if there is
 * none. */
function freeRow(world: World, fish: Swimmer, y: number, rows: readonly number[], taken: readonly number[]) {
    const { tank, mindRandom: random } = world;
    const isIn = (below: number) => {
        const top = topOf(fish, y + below);
        return top >= tank.top && top <= tank.bottom;
    };
    const isClear = (below: number) => taken.every((other) => Math.abs(other - below) >= fish.height * CLEAR);
    return drawOne(
        random,
        rows.filter((below) => isIn(below) && isClear(below))
    );
}

/** This fish going along with that one, at a place of its own; none if there is no room beside it. */
function along(world: World, fish: Swimmer, lead: Swimmer, lasts: Range): Aim | undefined {
    const { mindRandom: random } = world;
    const room = lead.named || fish.named ? SHOAL.named : 1;
    const row = within(random, SHOAL.row) * room * Math.max(lead.height, fish.height);
    const rows = ROWS.map((at) => at * row);
    const below = freeRow(world, fish, middleOf(lead).y, rows, rowsTaken(world, 'follow', lead.id));
    if (below === undefined) return undefined;
    return {
        kind: 'follow',
        id: lead.id,
        beside: within(random, SHOAL.beside) * lead.width * (random() < 0.5 ? -1 : 1),
        below,
        lag: within(random, SHOAL.lag),
        late: 0,
        sway: {
            far: within(random, SHOAL.sway.far) * lead.width,
            rate: within(random, SHOAL.sway.rate),
            phase: between(random, 0, 2 * Math.PI)
        },
        climb: within(random, SHOAL.climb),
        left: within(random, lasts)
    };
}

/** Whether a fish may go along with that one: on its plane, near enough, and not too fast for it. */
const keepsUp = (fish: Swimmer, lead: Swimmer) =>
    lead !== fish &&
    lead.depth === fish.depth &&
    lead.speed <= fish.speed * SHOAL.faster &&
    farFrom(fish, middleOf(lead)) < SHOAL.sight;

/** A fish joins the nearest shoal with room in it. */
function join(world: World, fish: Swimmer): Aim | undefined {
    if (followersOf(world, fish.id).length > 0) return undefined;
    const most = mostOf(world, SHOAL) - 1;
    const leads = world.fish.filter((lead) => {
        const already = followersOf(world, lead.id).length;
        return already > 0 && already < most && !lead.gold && isFree(world, lead) && keepsUp(fish, lead);
    });
    const [lead] = nearest(fish, leads);
    return lead && along(world, fish, lead, SHOAL.lasts);
}

/** A fish calls the others, and so many of the nearest go along with it: of the sociable ones free to, with nothing in
 * mind; the owner's fish, that follows none itself, has loners too. */
function call(world: World, lead: Swimmer, { count, lasts }: { count: Range; lasts: Range }): void {
    const { mindRandom: random } = world;
    const most = Math.max(0, mostOf(world, SHOAL) - 1 - followersOf(world, lead.id).length);
    const free = world.fish.filter(
        (fish) =>
            keepsUp(fish, lead) &&
            isFree(world, fish) &&
            isReady(fish) &&
            !fish.gold &&
            !fish.mind.aim &&
            (lead.gold || isSociable(fish)) &&
            followersOf(world, fish.id).length === 0
    );
    const some = Math.min(drawCount(random, count), most);
    for (const fish of nearest(lead, free).slice(0, some)) setOut(fish, along(world, fish, lead, lasts));
}

/** A fish notices a sight ahead of it that it had not, a moment after it is there, and makes up its mind once: it goes
 * to look, or lets it be. */
function notice(world: World, fish: Swimmer): Aim | undefined {
    const { mindRandom: random, sights } = world;
    const { mind } = fish;
    if (sights.length === 0 || random() >= STEP / LOOK.notice) return undefined;
    const fresh = sights.filter(
        ({ id, x, y }) =>
            id !== fish.id && !mind.seen.includes(id) && noseTo(fish, x) > 0 && farFrom(fish, { x, y }) < LOOK.sight
    );
    const sight = drawOne(random, fresh);
    if (!sight) return undefined;
    mind.seen = [...mind.seen.filter((seen) => sights.some(({ id }) => id === seen)), sight.id];
    if (random() >= fish.personality.temper.curious) return undefined;
    return look(world, fish, sight);
}

/** This fish going to look at that sight, unless enough do already. */
function look(world: World, fish: Swimmer, sight: Sight): Aim | undefined {
    const { mindRandom: random } = world;
    const taken = rowsTaken(world, 'look', sight.id);
    if (taken.length >= mostOf(world, LOOK)) return undefined;
    const row = within(random, LOOK.row) * fish.height;
    const below = freeRow(
        world,
        fish,
        sight.y,
        [0, ...ROWS].map((at) => at * row),
        taken
    );
    if (below === undefined) return undefined;
    return {
        kind: 'look',
        id: sight.id,
        at: sight.kind,
        near: within(random, LOOK.near),
        below,
        stay: within(random, LOOK.stay),
        faces: true,
        climb: within(random, LOOK.climb),
        left: within(random, LOOK.takes)
    };
}

/** Whether a fish's next whim is due, a step on: the one after it is drawn then. */
function isDue(random: Random, mind: Mind): boolean {
    mind.next -= STEP;
    if (mind.next > 0) return false;
    mind.next = within(random, WHIM);
    return true;
}

/** What a fish does now of its own will, if anything. */
function whim(world: World, fish: Swimmer): Aim | undefined {
    const { mindRandom: random } = world;
    const { mind } = fish;
    // The owner's fish follows none, looks at nothing and never rests: seldom, it calls a court
    if (fish.gold) {
        if (isDue(random, mind) && random() < COURT.chance) call(world, fish, COURT);
        return undefined;
    }
    if (mind.tired >= 1) {
        return {
            kind: 'rest',
            lane: within(random, REST.lane),
            climb: within(random, REST.climb),
            pace: within(random, REST.pace),
            left: within(random, REST.lasts)
        };
    }
    const seen = notice(world, fish);
    if (seen) return seen;
    if (!isDue(random, mind) || !isSociable(fish) || random() >= fish.personality.temper.social) return undefined;
    const joined = join(world, fish);
    // None to join: it calls some to it
    if (!joined) call(world, fish, SHOAL);
    return joined;
}

/** A fish sets out on what it has in mind, and keeps its lane to come back to. */
function setOut(fish: Swimmer, aim: Aim | undefined): void {
    if (!aim) return;
    fish.mind.aim = aim;
    leaveLane(fish);
}

/** Whether what a fish has in mind is lost to it at once: the one it follows gone, resting, too far or where there is
 * no room beside it; or, for one looked at, whose mind waits, a sight that is gone, but for the mouse now on it. */
function isLost(world: World, fish: Swimmer, aim: Aim): boolean {
    if (aim.kind === 'look') return fish.id === world.held && aim.at !== 'mouse' && !sightOf(world, aim.id);
    if (aim.kind === 'rest') return false;
    const lead = swimmerOf(world, aim.id);
    if (!lead || lead.exit || lead.mind.aim?.kind === 'rest') return true;
    const at = middleOf(lead);
    // Pressed against the top or the bottom of the water, it would swim over the one it follows
    const top = topOf(fish, at.y + aim.below);
    const squeezed = Math.abs(top - clamp(top, world.tank.top, world.tank.bottom));
    return farFrom(fish, at) > SHOAL.lost || squeezed > Math.abs(aim.below) / 2;
}

/** A fish goes on a step with what it has in mind. Whether it is done with it: its time is up, or it has looked long
 * enough, once there. */
function goOn(world: World, fish: Swimmer, aim: Aim): boolean {
    aim.left -= STEP;
    if (aim.kind === 'look') {
        const sight = sightOf(world, aim.id);
        const far = sight ? farFrom(fish, sight) : Infinity;
        if (sight) aim.faces = !fish.turn && noseTo(fish, sight.x) >= 0;
        // Gone or lost, it stays a moment more
        if (far > LOOK.lost && aim.left > LOOK.gone[1]) aim.left = within(world.mindRandom, LOOK.gone);
        // There, or nearly: half its own width from its middle to its nose, and as much again
        if (aim.faces && far < aim.near + (sight?.reach ?? 0) + fish.width) aim.stay -= STEP;
        if (aim.stay <= 0) return true;
    }
    return aim.left <= 0;
}

/** The minds of the fish, a step on: before they swim. */
export function think(world: World): void {
    world.sights = sightsIn(world);
    for (const fish of world.fish) {
        const { mind } = fish;
        if (mind.aim && isLost(world, fish, mind.aim)) mind.aim = undefined;
        // One looked at stops where it was, its mind too
        if (!isFree(world, fish)) continue;
        if (mind.aim) {
            if (!goOn(world, fish, mind.aim)) continue;
            if (mind.aim.kind === 'rest') mind.tired = within(world.mindRandom, REST.fresh);
            // It has seen it: it turns round and goes; its back to it already, it swims on
            if (mind.aim.kind === 'look' && mind.aim.faces && !fish.turn) startTurn(world, fish, false, Infinity);
            mind.aim = undefined;
            continue;
        }
        mind.tired = Math.min(mind.tired + STEP / fish.personality.temper.stamina, 1);
        if (isReady(fish)) setOut(fish, whim(world, fish));
    }
}

/** A fish says it is hungry once it is so much more than it need be to eat: only those that eat at the first pang ever
 * are. Else every fish would say so and nothing more, with none to feed them. */
const STARVED = 0.6;

/** What a fish is up to, for its card. */
export type Doing =
    | { kind: 'scared' | 'eats' | 'rests' | 'hungry' | 'swims' }
    /** Along with this fish, or with this one alone along with it. */
    | { kind: 'follows' | 'followed'; id: string }
    /** At the head of a shoal of so many, itself among them. */
    | { kind: 'leads'; count: number }
    /** In the court of the owner's fish, or the owner's with its own. */
    | { kind: 'escorts' | 'reigns' }
    /** Looking at this. */
    | { kind: 'looks'; at: Sight['kind']; id: string };

/** What this fish is up to: the first of these that is so. */
export function doing(world: World, fish: Swimmer): Doing {
    const { aim, shaken } = fish.mind;
    // Shaken still, it may go for a crumb once its dash is over
    if (fish.eating.meal !== undefined) return { kind: 'eats' };
    if (shaken > 0) return { kind: 'scared' };
    if (aim?.kind === 'rest') return { kind: 'rests' };
    if (aim?.kind === 'look') return { kind: 'looks', at: aim.at, id: aim.id };
    if (aim?.kind === 'follow') {
        return swimmerOf(world, aim.id)?.gold ? { kind: 'escorts' } : { kind: 'follows', id: aim.id };
    }
    const [first, second, ...others] = followersOf(world, fish.id);
    if (first && fish.gold) return { kind: 'reigns' };
    if (first) return second ? { kind: 'leads', count: 3 + others.length } : { kind: 'followed', id: first.id };
    // A far fish eats nothing, whatever falls (meals.ts)
    const isHungry = fish.depth > 0 && fish.eating.hunger - fish.personality.appetite.want > STARVED;
    return { kind: isHungry ? 'hungry' : 'swims' };
}
