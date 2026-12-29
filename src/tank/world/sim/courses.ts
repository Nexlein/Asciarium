// How a fish goes about what it has in mind (docs/adr/0080-the-fish-have-a-mind-of-their-own.md): each step, the height
// it climbs or dives to, the way it faces and its pace. minds.ts says what it has in mind, swim.ts swims it.
import { STEP, clamp, lineOf, middleOf, swimmerOf } from './place.ts';
import { sightOf } from './sights.ts';
import type { Aim, Swimmer, World } from './types.ts';

/** How it climbs or dives: as fast as so many times what is left to go each second, at most this many pixels a second,
 * going along with another or to a sight; going down to rest. */
const CLIMB = { ease: 2, most: 46, rest: 20 } as const;
/** How it keeps its place by another. The share of the way left it swims each second; the least and the most of its own
 * pace; how far past its place it may be, in pixels, before it turns back for it; how close to it, coming the other
 * way, before it turns round to go along; and how far from a wall it waits, at least, for the other to come back. */
const PLACE = { ease: 0.7, least: 0.12, most: 2.3, past: 190, close: 60, wall: 24 } as const;
/** How it comes to a sight: the share of the way left it swims each second, the most of its pace, and its pace once its
 * nose is past the sight, till it has room to turn back. */
const COME = { ease: 0.9, most: 1.7, past: 0.9 } as const;

/** A step of what a fish has in mind: the y its line's top goes to, how fast at most, in pixels a second, the way it
 * faces (undefined: as the walls have it) and the share of its speed it swims at. */
export interface Course {
    top: number;
    climb: number;
    face: Swimmer['facing'] | undefined;
    pace: number;
    /** Whether its gait still has a say in its pace. */
    gait: boolean;
}

/** Which way a fish goes, 1 right, -1 left: the way it will face, once it turns round. */
function wayOf(fish: Pick<Swimmer, 'facing' | 'turn'>): number {
    return (fish.facing === 'right') === !fish.turn ? 1 : -1;
}

const facing = (way: number): Swimmer['facing'] => (way > 0 ? 'right' : 'left');

/** How fast to climb to this height, slower as it nears it. */
const climbFor = (fish: Swimmer, top: number) => Math.min(Math.abs(top - fish.y) * CLIMB.ease, CLIMB.most);

/** Along with another: at its side, turning round a moment after it, faster or slower to keep its place. */
function along(world: World, fish: Swimmer, aim: Extract<Aim, { kind: 'follow' }>): Course | undefined {
    const lead = swimmerOf(world, aim.id);
    if (!lead) return undefined;
    const { tank } = world;
    const at = middleOf(lead);
    // Its place, no nearer to a wall than it needs to turn round: it waits there, not with its nose on the glass
    const clear = fish.width / 2 + Math.max(fish.reach, PLACE.wall);
    const beside = at.x + aim.beside;
    const place = clamp(beside, tank.left + clear, tank.right - clear);
    const own = wayOf(fish);
    const waits = own === Math.sign(beside - place);
    const its = wayOf(lead);
    const ahead = (place - middleOf(fish).x) * own;
    let way = own;
    if (own === its) {
        aim.late = 0;
        if (ahead < -PLACE.past) way = -own;
    } else if (ahead < PLACE.close) {
        aim.late += STEP;
        if (aim.late >= aim.lag) {
            way = its;
            aim.late = 0;
        }
    }
    const withIt = own === its && !waits ? lead.speed * lead.pace : 0;
    const top = at.y + aim.below - fish.height / 2;
    return {
        top,
        climb: climbFor(fish, top),
        face: facing(way),
        pace: clamp((withIt + ahead * PLACE.ease) / fish.speed, waits ? 0 : PLACE.least, PLACE.most),
        gait: false
    };
}

/** To a sight: up to it and there still, facing it. One with its nose past it swims on till it has room to turn back;
 * one whose sight is gone stays where it is. */
function toward(world: World, fish: Swimmer, aim: Extract<Aim, { kind: 'look' }>): Course {
    const sight = sightOf(world, aim.id);
    const own = wayOf(fish);
    // At the height it is at
    const level = { top: fish.y, climb: 0, gait: false };
    if (!sight) return { ...level, face: facing(own), pace: 0 };
    const near = aim.near + sight.reach;
    const past = middleOf(fish).x - sight.x;
    // From its nose to the sight, and from the sight to its tail, the way it goes
    const nose = -past * own - fish.width / 2;
    const tail = past * own - fish.width / 2;
    if (nose < 0) return { ...level, face: tail >= near ? facing(-own) : undefined, pace: COME.past };
    const left = nose - near;
    const top = sight.y + aim.below - fish.height / 2;
    return {
        top,
        // Come too close, as a creature swims up to it, it climbs no more: it would swim over it
        climb: left > -near / 2 ? climbFor(fish, top) : 0,
        face: facing(own),
        pace: clamp((left * COME.ease) / fish.speed, 0, COME.most),
        gait: false
    };
}

/** What a fish does this step for what it has in mind; undefined, nothing: it swims its own way. */
export function courseOf(world: World, fish: Swimmer): Course | undefined {
    const { aim } = fish.mind;
    if (!aim) return undefined;
    if (aim.kind === 'follow') return along(world, fish, aim);
    if (aim.kind === 'look') return toward(world, fish, aim);
    const top = lineOf(world.tank, aim.lane, fish.bob) + (fish.y - fish.line);
    return { top, climb: Math.min(climbFor(fish, top), CLIMB.rest), face: undefined, pace: aim.pace, gait: true };
}
