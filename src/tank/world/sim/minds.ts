// What each fish has in mind (docs/adr/0080-the-fish-have-a-mind-of-their-own.md): now and then it joins others for a
// while, goes to look at something new, or rests low in the water, as its temper has it (personality.ts), and nothing
// is planned: each draws for itself, from what it sees. The owner's fish, seldom, has a court. How it goes about it is
// courses.ts's; a fright comes before (frights.ts), and a crumb (meals.ts).
import { drawCount, drawOne, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import { STEP, clamp, inSight, leaveLane, middleOf } from './place.ts';
import { sightOf, sightsIn } from './sights.ts';
import { startTurn } from './turning.ts';
import type { Aim, Mind, Sight, Swimmer, World } from './types.ts';

/** Seconds from one whim to the next, the first one once a fish has come in too. */
const WHIM = [8, 30] as const;
/** A shoal: how sociable a fish must be to swim with others (under it, a loner); how far it sees one to go along with,
 * and loses it, in pixels; how much faster than its own cruise that one may go; for how long; how far beside it, in
 * that one's widths; how far over or under it for each row, in heights, and how many times that where a name shows
 * under either; how late it turns round after it; how many it calls to it where it finds no shoal to join. As large as
 * `share` of the fish that swim, but `least` at least. */
const SHOAL = {
    social: 0.4,
    sight: 640,
    lost: 860,
    faster: 2.1,
    lasts: [15, 40],
    beside: [0.2, 0.95],
    row: [1.35, 1.8],
    named: 2,
    lag: [0.1, 0.8],
    count: [2, 4],
    share: 0.2,
    least: 4
} as const;
/** A court about the owner's fish: how often one of its whims calls one, how many come, and for how long. */
const COURT = { chance: 0.05, count: [3, 5], lasts: [18, 34] } as const;
/** A look: how far a fish sees a sight, and loses it, in pixels; how many seconds it takes to notice it, on average;
 * how near its nose comes, in pixels; how far apart those who look are, in heights; how long it takes at most, how long
 * it stays once there, and how long once the sight is gone. As many look at one at once as `share` of the fish that
 * swim, but `least` at least. */
const LOOK = {
    sight: 520,
    lost: 760,
    notice: 2.2,
    near: [58, 110],
    row: [1.4, 2],
    takes: [14, 22],
    stay: [3, 8],
    gone: 1.6,
    share: 0.17,
    least: 2
} as const;
/** A rest: how low, 1 the bottom, at what share of its pace, for how long. How tired a fish is as it comes in. */
const REST = { lane: [0.84, 1], pace: [0.25, 0.45], lasts: [12, 28], tired: [0, 0.85] } as const;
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

/** How many at most, `share` of the fish that swim but `least`. */
const mostOf = (world: World, share: number, least: number) => Math.max(least, Math.round(world.fish.length * share));

/** The fish that go along with this one. */
const followersOf = (world: World, id: string) =>
    world.fish.filter(({ mind: { aim } }) => aim?.kind === 'follow' && aim.id === id);

/** Whether a fish swims free, where the others see it: nothing keeps it from having something in mind. */
const isFree = (world: World, fish: Swimmer) => fish.id !== world.held && !fish.exit && inSight(world, fish);

/** Whether it is at nothing that something else in mind would cut short: a hop, cut, would drop it in one step. */
const isReady = (fish: Swimmer) =>
    fish.eating.meal === undefined && fish.dash === 0 && !fish.turn && fish.move.now?.kind !== 'hop';

/** Whether a fish swims with others now and then: not a loner. */
const isSociable = (fish: Swimmer) => fish.personality.temper.social > SHOAL.social;

const farFrom = (fish: Swimmer, { x, y }: { x: number; y: number }) => {
    const at = middleOf(fish);
    return Math.hypot(at.x - x, at.y - y);
};

/** These fish, the nearest to this one first. */
const nearest = (fish: Swimmer, others: readonly Swimmer[]) =>
    others.toSorted((a, b) => farFrom(fish, middleOf(a)) - farFrom(fish, middleOf(b)));

/** Of these heights about something, in pixels, one drawn in the tank and clear of those taken; none if there is
 * none. */
function freeRow(world: World, fish: Swimmer, y: number, rows: readonly number[], taken: readonly number[]) {
    const { tank, mindRandom: random } = world;
    const isIn = (below: number) => {
        const top = y + below - fish.height / 2;
        return top >= tank.top && top <= tank.bottom;
    };
    const isClear = (below: number) => taken.every((other) => Math.abs(other - below) >= fish.height * 1.2);
    return drawOne(
        random,
        rows.filter((below) => isIn(below) && isClear(below))
    );
}

/** This fish going along with that one, at a place of its own; none if there is no room beside it. */
function along(world: World, fish: Swimmer, lead: Swimmer, lasts: Range) {
    const { mindRandom: random } = world;
    const taken = followersOf(world, lead.id).flatMap(({ mind: { aim } }) => (aim?.kind === 'follow' ? aim.below : []));
    const room = lead.named || fish.named ? SHOAL.named : 1;
    const row = within(random, SHOAL.row) * room * Math.max(lead.height, fish.height);
    const rows = ROWS.map((at) => at * row);
    const below = freeRow(world, fish, middleOf(lead).y, rows, taken);
    if (below === undefined) return undefined;
    const beside = within(random, SHOAL.beside) * lead.width * (random() < 0.5 ? -1 : 1);
    const lag = within(random, SHOAL.lag);
    return { kind: 'follow', id: lead.id, beside, below, lag, late: 0, left: within(random, lasts) } satisfies Aim;
}

/** Whether a fish may go along with that one: on its plane, near enough, and not too fast for it. */
const keepsUp = (world: World, fish: Swimmer, lead: Swimmer) =>
    lead !== fish &&
    lead.depth === fish.depth &&
    isFree(world, lead) &&
    lead.speed <= fish.speed * SHOAL.faster &&
    farFrom(fish, middleOf(lead)) < SHOAL.sight;

/** A fish joins the nearest shoal with room in it. */
function join(world: World, fish: Swimmer): Aim | undefined {
    if (followersOf(world, fish.id).length > 0) return undefined;
    const most = mostOf(world, SHOAL.share, SHOAL.least) - 1;
    const leads = world.fish.filter(
        (lead) =>
            keepsUp(world, fish, lead) &&
            !lead.gold &&
            followersOf(world, lead.id).length > 0 &&
            followersOf(world, lead.id).length < most
    );
    const [lead] = nearest(fish, leads);
    return lead && along(world, fish, lead, SHOAL.lasts);
}

/** A fish calls the others with nothing in mind, and so many of the nearest go along with it: sociable ones, or any
 * with the owner's fish, that follows none itself. */
function call(world: World, lead: Swimmer, { count, lasts }: { count: Range; lasts: Range }): void {
    const { mindRandom: random } = world;
    const most = mostOf(world, SHOAL.share, SHOAL.least) - 1 - followersOf(world, lead.id).length;
    const free = world.fish.filter(
        (fish) =>
            keepsUp(world, fish, lead) &&
            isReady(fish) &&
            !fish.gold &&
            !fish.mind.aim &&
            (lead.gold || isSociable(fish)) &&
            followersOf(world, fish.id).length === 0
    );
    const some = Math.min(drawCount(random, count), most);
    for (const fish of nearest(lead, free).slice(0, some)) setOut(fish, along(world, fish, lead, lasts));
}

/** A fish notices a sight it had not, a moment after it is there, and makes up its mind once: it goes to look, or lets
 * it be. */
function notice(world: World, fish: Swimmer): Aim | undefined {
    const { mindRandom: random, sights } = world;
    const { mind } = fish;
    const fresh = sights.filter(
        (sight) => sight.id !== fish.id && !mind.seen.includes(sight.id) && farFrom(fish, sight) < LOOK.sight
    );
    const sight = drawOne(random, fresh);
    if (!sight || random() >= STEP / LOOK.notice) return undefined;
    mind.seen = [...mind.seen.filter((seen) => sights.some(({ id }) => id === seen)), sight.id];
    if (random() >= fish.personality.temper.curious) return undefined;
    return look(world, fish, sight);
}

/** This fish going to look at that sight, unless enough do already. */
function look(world: World, fish: Swimmer, sight: Sight): Aim | undefined {
    const { mindRandom: random } = world;
    const taken = world.fish.flatMap(({ mind: { aim } }) =>
        aim?.kind === 'look' && aim.id === sight.id ? aim.below : []
    );
    if (taken.length >= mostOf(world, LOOK.share, LOOK.least)) return undefined;
    const row = within(random, LOOK.row) * fish.height;
    const below = freeRow(
        world,
        fish,
        sight.y,
        [0, ...ROWS].map((at) => at * row),
        taken
    );
    if (below === undefined) return undefined;
    const near = within(random, LOOK.near);
    return {
        kind: 'look',
        id: sight.id,
        at: sight.kind,
        near,
        below,
        stay: within(random, LOOK.stay),
        left: within(random, LOOK.takes)
    };
}

/** What a fish does now of its own will, if anything. */
function whim(world: World, fish: Swimmer): Aim | undefined {
    const { mindRandom: random } = world;
    const { mind } = fish;
    // The owner's fish follows none, and nothing here is new to it
    if (!fish.gold) {
        if (mind.tired >= 1) {
            const lane = within(random, REST.lane);
            return { kind: 'rest', lane, pace: within(random, REST.pace), left: within(random, REST.lasts) };
        }
        const seen = notice(world, fish);
        if (seen) return seen;
    }
    mind.next -= STEP;
    if (mind.next > 0) return undefined;
    mind.next = within(random, WHIM);
    if (fish.gold) {
        if (random() < COURT.chance) call(world, fish, COURT);
        return undefined;
    }
    if (!isSociable(fish) || random() >= fish.personality.temper.social) return undefined;
    const joined = join(world, fish);
    // None to join: it calls one to it
    if (!joined) call(world, fish, SHOAL);
    return joined;
}

/** A fish sets out on what it has in mind, and keeps its lane to come back to. */
function setOut(fish: Swimmer, aim: Aim | undefined): void {
    if (!aim) return;
    fish.mind.aim = aim;
    leaveLane(fish);
}

/** Whether the one a fish follows is lost to it: gone, resting, too far or where there is no room beside it. */
function isLost(world: World, fish: Swimmer, aim: Aim): boolean {
    if (aim.kind !== 'follow') return false;
    const lead = world.fish.find(({ id }) => id === aim.id);
    if (!lead || lead.exit || lead.mind.aim?.kind === 'rest') return true;
    const at = middleOf(lead);
    // Pressed against the top or the bottom of the water, it would swim over the one it follows
    const top = at.y + aim.below - fish.height / 2;
    const squeezed = Math.abs(top - clamp(top, world.tank.top, world.tank.bottom));
    return farFrom(fish, at) > SHOAL.lost || squeezed > Math.abs(aim.below) / 2;
}

/** Whether a fish has done what it had in mind: its time is up, or it has looked long enough, once there. */
function isDone(world: World, fish: Swimmer, aim: Aim): boolean {
    aim.left -= STEP;
    if (aim.kind === 'look') {
        const sight = sightOf(world, aim.id);
        const far = sight ? farFrom(fish, sight) : Infinity;
        if (far > LOOK.lost) aim.left = Math.min(aim.left, LOOK.gone);
        else if (far < aim.near + (sight?.reach ?? 0) + fish.width) aim.stay -= STEP;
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
            if (!isDone(world, fish, mind.aim)) continue;
            if (mind.aim.kind === 'rest') mind.tired = 0;
            // It has seen it: it turns round and goes
            if (mind.aim.kind === 'look' && !fish.turn) startTurn(world, fish, false, Infinity);
            mind.aim = undefined;
            continue;
        }
        mind.tired = Math.min(mind.tired + STEP / fish.personality.temper.stamina, 1);
        if (isReady(fish)) setOut(fish, whim(world, fish));
    }
}

/** A fish says it is hungry once it is so much more than it need be to eat: else all would, with none to feed them. */
const STARVED = 0.4;

/** What a fish is up to, for its card: the first of these that is so. */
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

export function doing(world: World, fish: Swimmer): Doing {
    const { aim, shaken } = fish.mind;
    if (shaken > 0) return { kind: 'scared' };
    if (fish.eating.meal !== undefined) return { kind: 'eats' };
    if (aim?.kind === 'rest') return { kind: 'rests' };
    if (aim?.kind === 'look') return { kind: 'looks', at: aim.at, id: aim.id };
    if (aim?.kind === 'follow') {
        const isCourt = world.fish.some(({ id, gold }) => gold && id === aim.id);
        return isCourt ? { kind: 'escorts' } : { kind: 'follows', id: aim.id };
    }
    const [first, second, ...others] = followersOf(world, fish.id);
    if (first && fish.gold) return { kind: 'reigns' };
    if (first) return second ? { kind: 'leads', count: 3 + others.length } : { kind: 'followed', id: first.id };
    return { kind: fish.eating.hunger - fish.personality.appetite.want > STARVED ? 'hungry' : 'swims' };
}
