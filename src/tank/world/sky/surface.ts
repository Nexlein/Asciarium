// The weather at the water's surface, seen from under it for the whole visit (docs/adr/0082-weather-at-the-surface.md):
// a ring where each drop of rain lands, a snowflake that melts as it sinks, and, some snowy visits, ice that floats
// by. It falls as hard as in the sky (sky.ts), harder and lighter by turns, each piece drawn within ranges. Heights
// count from the foot of the surface's waves, down. Pure: surface-view.ts draws it.
import { between, drawCount, drawNear, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import type { Fall } from './sky.ts';
import { clamp } from '../geometry.ts';

/** A piece of the weather: its middle across, and its middle down (a floe's top), in pixels; how wide it is, in
 * pixels, at its full size, and how much of that size it shows; its opacity; how far it leans, in degrees. */
export interface Piece {
    id: number;
    kind: 'ring' | 'flake' | 'floe';
    x: number;
    y: number;
    wide: number;
    scale: number;
    opacity: number;
    lean: number;
}

/** How many land each second along a thousand pixels of water, at the lightest and the hardest; the water it is counted
 * along, in pixels, however narrow or wide the window: a phone's downpour is one too, and on the widest it still comes
 * and goes; how much harder and lighter it gets by turns, as a share of that, and how long a turn takes, in seconds;
 * how many show at once at most, so it all stays light to draw. */
export const RATE: Record<Fall['kind'], Range> = { rain: [2, 20], snow: [1.5, 7] };
export const COUNTED = [700, 2400] as const;
const GUSTS = { swing: [0.3, 0.85], turn: [15, 45] } as const;
export const MOST = 64;

/** A ring: how long it spreads, in seconds; how high and how wide, in pixels, and how clear, the farthest and the
 * nearest; how much its width strays; the share of it that shows as it starts. */
const RING = {
    life: [0.7, 1.4],
    y: [-10, 7],
    wide: [12, 40],
    clear: [0.5, 0.95],
    stray: [0.8, 1.25],
    starts: 0.2
} as const;

/** A flake: how long it takes to melt, in seconds; where it lands and how far it sinks, in pixels; how far it sways
 * either way, in pixels, and how many times; its width; how clear it is; how far it turns, in degrees, and the share of
 * it left as it goes. */
const FLAKE = {
    life: [1.8, 5],
    y: [-10, -2],
    sinks: [16, 64],
    sway: [2, 10],
    sways: [0.5, 1.5],
    wide: [8, 15],
    clear: [0.55, 0.95],
    turn: [-90, 90],
    left: 0.25
} as const;

/** The ice: how often a snowy visit has some; how many floes along a thousand pixels, one at least; how wide each is,
 * in pixels, how clear, and where its top floats; how fast they all drift, one way, in pixels a second; how far each
 * bobs, in pixels, and leans, in degrees, either way, and how long that takes, in seconds. They come and go `past`
 * pixels beyond the sides, each in its own part of the way round, within the first `within` of it; the way is at least
 * `room` pixels long for each, so none ever meets another, the window made narrow too. */
export const ICE = {
    chance: 0.5,
    floes: [0.9, 3.2],
    wide: [60, 150],
    clear: [0.7, 1],
    y: [-19, -14],
    speed: [2.5, 9],
    bob: [0.6, 2],
    lean: [0.4, 2],
    turn: [4, 9],
    past: 170,
    within: 0.45,
    room: 290
} as const;

export interface Surface {
    /** What there is to draw now. */
    pieces(): readonly Piece[];
    /** Moves it all on, over water this many pixels wide; by no time at all, it only takes the width. */
    advance(seconds: number, width: number): void;
    /** Takes away all that lands, for a visitor who asked for less motion: the ice stays, still. */
    clear(): void;
}

/** How many thousand pixels of water the weather is counted along. */
const thousands = (width: number) => clamp(width, ...COUNTED) / 1000;

/** What lands, and how it looks at its `age`, in seconds. */
interface Landing {
    piece: Piece;
    age: number;
    life: number;
    /** Its look, `done` of its life gone, from 0 to 1. */
    look: (piece: Piece, done: number) => void;
}

function landRing(random: Random, id: number, x: number): Landing {
    // How near it is: lower, wider and clearer
    const near = random();
    const from = ([far, close]: Range) => far + near * (close - far);
    const clear = from(RING.clear);
    const wide = from(RING.wide) * within(random, RING.stray);
    return {
        piece: { id, kind: 'ring', x, y: from(RING.y), wide, scale: RING.starts, opacity: clear, lean: 0 },
        age: 0,
        life: within(random, RING.life),
        look(piece, done) {
            piece.scale = RING.starts + (1 - RING.starts) * (1 - (1 - done) ** 2);
            piece.opacity = clear * (1 - done);
        }
    };
}

function landFlake(random: Random, id: number, x: number): Landing {
    const y = within(random, FLAKE.y);
    const sinks = within(random, FLAKE.sinks);
    const sway = within(random, FLAKE.sway) * (random() < 0.5 ? -1 : 1);
    const turns = within(random, FLAKE.sways) * 2 * Math.PI;
    const clear = within(random, FLAKE.clear);
    const turn = within(random, FLAKE.turn);
    return {
        piece: { id, kind: 'flake', x, y, wide: within(random, FLAKE.wide), scale: 1, opacity: clear, lean: 0 },
        age: 0,
        life: within(random, FLAKE.life),
        look(piece, done) {
            piece.x = x + sway * Math.sin(done * turns);
            piece.y = y + sinks * done;
            piece.lean = turn * done;
            piece.scale = 1 - (1 - FLAKE.left) * done;
            piece.opacity = clear * (1 - done ** 2);
        }
    };
}

/** How each kind lands. */
const LAND: Record<Fall['kind'], typeof landRing> = { rain: landRing, snow: landFlake };

/** The visit's floes on water this wide, some snowy visits; `drift` moves them on, over water as wide as it is now. */
function drawFloes(random: Random, width: number): { floes: Piece[]; drift: (seconds: number, width: number) => void } {
    const isIcy = random() < ICE.chance;
    const [least, most] = ICE.floes;
    const along = thousands(width);
    const count = isIcy ? Math.max(1, drawNear(random, [least * along, most * along])) : 0;
    const roundOf = (wide: number) => Math.max(wide + 2 * ICE.past, count * ICE.room);
    const speed = within(random, ICE.speed) * (random() < 0.5 ? -1 : 1);
    // The first one in sight as the page opens, so a page held still shows ice too; the others after it, all the way
    // round
    const first = (ICE.past + random() * width) / roundOf(width);
    const drawn = Array.from({ length: count }, (_, at) => {
        const wide = drawCount(random, ICE.wide);
        const opacity = within(random, ICE.clear);
        const floe: Piece = { id: -1 - at, kind: 'floe', x: 0, y: 0, wide, scale: 1, opacity, lean: 0 };
        return {
            floe,
            from: first + (at === 0 ? 0 : at + random() * ICE.within) / count,
            y: within(random, ICE.y),
            bob: within(random, ICE.bob),
            lean: within(random, ICE.lean),
            turn: within(random, ICE.turn),
            starts: random()
        };
    });
    let t = 0;
    // How far they have all gone, a share of the way round: the width may change on the way
    let gone = 0;
    return {
        floes: drawn.map(({ floe }) => floe),
        drift(seconds, wide) {
            const round = roundOf(wide);
            t += seconds;
            gone += (seconds * speed) / round;
            for (const { floe, from, y, bob, lean, turn, starts } of drawn) {
                const place = from + gone;
                floe.x = (place - Math.floor(place)) * round - ICE.past;
                const swing = 2 * Math.PI * (t / turn + starts);
                floe.y = y + bob * Math.sin(swing);
                floe.lean = lean * Math.cos(swing);
            }
        }
    };
}

/** The weather at the surface of water this wide, under what falls from the sky. */
export function createSurface(
    random: Random,
    { kind, strength }: Pick<Fall, 'kind' | 'strength'>,
    width: number
): Surface {
    const [least, most] = RATE[kind];
    const rate = least + strength * (most - least);
    const swing = within(random, GUSTS.swing);
    const turn = within(random, GUSTS.turn);
    const starts = random();
    // How much is still to fall before the next lands: each its own, so they never come as a beat
    const drawWait = () => -Math.log(1 - random());
    let wait = drawWait();
    let t = 0;
    let id = 0;
    let landings: Landing[] = [];
    const { floes, drift } = kind === 'snow' ? drawFloes(random, width) : { floes: [], drift: () => {} };
    drift(0, width);
    return {
        pieces: () => [...floes, ...landings.map(({ piece }) => piece)],
        advance(seconds, wide) {
            t += seconds;
            drift(seconds, wide);
            for (const landing of landings) landing.age += seconds;
            landings = landings.filter(({ age, life }) => age < life);
            for (const { piece, age, life, look } of landings) look(piece, age / life);
            const gust = 1 + swing * Math.sin(2 * Math.PI * (t / turn + starts));
            wait -= seconds * rate * gust * thousands(wide);
            while (wait <= 0) {
                wait += drawWait();
                if (landings.length < MOST) landings.push(LAND[kind](random, id++, between(random, 0, wide)));
            }
        },
        clear() {
            landings = [];
        }
    };
}
