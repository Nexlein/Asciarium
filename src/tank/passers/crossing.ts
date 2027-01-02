// A creature passing by (docs/adr/0077-passers-by.md): the way it goes through the tank, drawn as it comes, and how it
// swims it, frame after frame, one stroke after another; what it does when touched. In CSS pixels of the tank, its
// middle where told. Pure: no page.
import { drawCount, drawOne, drawWeighted, within } from '../world/chance.ts';
import type { Random, Range } from '../world/chance.ts';
import type { Box } from '../world/sim.ts';
import { smooth } from '../world/easing.ts';
import type { Habit, Held, Reaction, Way } from './habits.ts';
import { LEVEL, TURN, pushAt } from './parts.ts';
import type { Moment, Posture } from './parts.ts';
import { clamp } from '../world/geometry.ts';

/** The room it swims in: the tank's size, how high and how low it goes, and how far past an edge nothing of it
 * shows. */
interface Room {
    width: number;
    height: number;
    top: number;
    bottom: number;
    beyond: number;
}

/** The room as it sets off: whether it may come and leave by the surface, not under a phone's words, which take the top
 * of the tank; and where the words are, which hide what passes behind them. */
export interface Waters extends Room {
    open: boolean;
    words?: Box | undefined;
}

/** The ways through the tank: how often each, for a creature with no liking of its own (Habit.ways), how many stops on
 * it, how often it rests at one and for how many seconds, how many times its speed it goes at, and whether it leaves by
 * another edge than it came by, by the same, or by any; how far in it goes, as a share of the tank, anywhere unless
 * told. */
const WAYS = [
    { way: 'through', weight: 0.26, stops: [0, 2], rests: 0, rest: [0, 0], pace: [0.85, 1.25], leaves: 'across' },
    { way: 'about', weight: 0.22, stops: [1, 3], rests: 0.75, rest: [2, 7], pace: [0.7, 1.1], leaves: 'any' },
    {
        way: 'back',
        weight: 0.16,
        stops: [1, 1],
        rests: 0.4,
        rest: [1, 4],
        pace: [0.8, 1.3],
        leaves: 'back',
        deep: [0.25, 0.75]
    },
    { way: 'hurry', weight: 0.13, stops: [0, 1], rests: 0, rest: [0, 0], pace: [1.8, 2.7], leaves: 'across' },
    { way: 'home', weight: 0.13, stops: [4, 8], rests: 0.7, rest: [4, 14], pace: [0.55, 0.9], leaves: 'any' },
    {
        way: 'peek',
        weight: 0.1,
        stops: [1, 1],
        rests: 1,
        rest: [1.5, 5],
        pace: [0.6, 1.1],
        leaves: 'back',
        deep: [0.05, 0.12]
    }
] as const satisfies readonly Course[];
interface Course {
    way: Way;
    weight: number;
    stops: Range;
    rests: number;
    rest: Range;
    pace: Range;
    leaves: 'across' | 'back' | 'any';
    deep?: Range;
}

/** Where its stops may be, as shares of the tank's width, and of the height it swims in; how many it draws, at most,
 * for one the words do not hide. */
const STOPS = { across: [0.1, 0.9], down: [0.04, 0.96], tries: 5 } as const;
/** What a creature draws for itself, beside its habits: seconds it takes to turn round; how fast it bobs up and down
 * as it goes, in pixels a second; how readily it takes up a new speed and a new posture, more at once each second; how
 * much slower it strokes as it rests; how fast the strongest current carries it, in pixels a second; how many seconds
 * it stays before it makes for its way out, whatever stops it has left; and how often each stop finds it in another
 * posture. */
const OWN = {
    turns: [0.5, 1.2],
    bobs: [0, 13],
    steers: [1.1, 2.4],
    settles: [1.3, 3],
    idles: [0.35, 0.7],
    drifts: [12, 34],
    patience: [45, 150],
    shifts: 0.7
} as const;
/** A larger tank is crossed faster, a phone's slower: the width its speeds are for, in pixels, and how many times as
 * fast it may go at least and at most. */
const SCREEN = { width: 1440, times: [0.65, 1.5] } as const;
/** How near a stop is near enough, in pixels, and more for one it only goes by, in seconds of its speed: it cuts the
 * corner; how far off it slows down for a rest, in seconds of its speed too. */
const [NEAR, CUTS, SLOWS] = [30, 0.6, 1.1] as const;
/** The least a creature seen from its side narrows to as it turns round: thinner, it would be a line. */
const THINNEST = 0.3;
/** A stop nearly over or under it, less than this to one side, in pixels, does not make it turn round. */
const ASIDE = 24;
/** How much slower it goes while it speaks. */
const SPEAKING = 0.35;

/** A place on its way, as shares of the room, or past an edge; seconds it rests there; how it holds itself as it goes
 * there, and there. */
interface Stop {
    x: number;
    y: number;
    out?: 'left' | 'right' | 'foot' | 'top';
    rest: number;
    going: Posture;
    resting: Posture;
}

/** What it lets out as it swims, where, a bubble the way it looks, from -1 to 1, 0 at the visitor; and that it takes
 * other colours. */
export interface Trail {
    bubble(x: number, y: number, look: number): void;
    ink(x: number, y: number): void;
    dye(): void;
}

/** A creature on its way, as it is now. */
export interface Crossing {
    readonly x: number;
    readonly y: number;
    /** How it holds itself. */
    readonly moment: Moment;
    /** How much it glows, from 0 to 1. */
    readonly glow: number;
    /** Whether it is out of the tank for good. */
    readonly isOver: boolean;
    /** Moves it on by this many seconds, in this room; slower while it speaks; carried along as hard as the water flows
     * where it is, `flow`, from -1 to 1. */
    step(seconds: number, room: Room, isSpeaking?: boolean, flow?: number): void;
    /** The visitor touched it here: it does something, unless it is still at it. Whether it does. */
    touch(from: { x: number; y: number }): boolean;
}

const drawHeld = (random: Random, held: Held): Posture => ({
    tuck: held.tuck ? within(random, held.tuck) : 0,
    spread: held.spread ? within(random, held.spread) : 0,
    lean: held.lean ? within(random, held.lean) : 0,
    tilt: held.tilt ? within(random, held.tilt) : 0
});
const PARTS = Object.keys(LEVEL) as (keyof Posture)[];

/** How much of the way left something goes in this many seconds, at this rate. */
const eased = (seconds: number, rate: number) => 1 - Math.exp(-seconds * rate);

/** An edge, drawn by how often this creature takes each, a wall being either. */
function drawEdge(random: Random, edges: Habit['edges'], open: boolean): NonNullable<Stop['out']> {
    const { edge } = drawWeighted(random, [
        { edge: 'side', weight: edges.side },
        { edge: 'foot', weight: edges.foot },
        { edge: 'top', weight: open ? edges.top : 0 }
    ] as const);
    return edge === 'side' ? drawOne(random, ['left', 'right'] as const) : edge;
}

/** Whether the words hide this place, in shares of the room. */
function isHidden(x: number, y: number, { width, top, bottom, words }: Waters): boolean {
    if (!words) return false;
    const [across, down] = [x * width - words.left, top + y * (bottom - top) - words.top];
    return across > 0 && across < words.width && down > 0 && down < words.height;
}

/** Its way through the tank: where it comes in, its stops, and where it leaves. */
function drawWay(random: Random, habit: Habit, room: Waters): { stops: Stop[]; pace: number } {
    const way: Course = drawWeighted(
        random,
        WAYS.map((each) => Object.assign({}, each, { weight: each.weight * (habit.ways?.[each.way] ?? 1) }))
    );
    const swim = () => drawHeld(random, drawWeighted(random, habit.swims));
    let going = swim();
    const stop = (x: number, y: number, out?: Stop['out']): Stop => {
        if (random() < OWN.shifts) going = swim();
        const rests = !out && random() < way.rests;
        return {
            x,
            y,
            going,
            rest: rests ? within(random, way.rest) : 0,
            resting: drawHeld(random, drawWeighted(random, habit.rests)),
            ...(out && { out })
        };
    };
    const anywhere = (tries: number = STOPS.tries): readonly [number, number] => {
        const [x, y] = [within(random, STOPS.across), within(random, STOPS.down)];
        return tries > 1 && isHidden(x, y, room) ? anywhere(tries - 1) : [x, y];
    };
    const from = drawEdge(random, habit.edges, room.open);
    const start = stop(...anywhere(), from);
    /** So far in from the edge it came by. */
    const inside = (deep: number): readonly [number, number] => {
        if (from === 'left' || from === 'right') return [from === 'left' ? deep : 1 - deep, start.y];
        return [start.x, from === 'top' ? deep : 1 - deep];
    };
    const { deep } = way;
    const stops = Array.from({ length: drawCount(random, way.stops) }, () =>
        stop(...(deep ? inside(within(random, deep)) : anywhere()))
    );
    const across = () => {
        if (from === 'left') return 'right';
        if (from === 'right') return 'left';
        const other = from === 'foot' ? 'top' : 'foot';
        const isOpen = habit.edges[other] > 0 && (other === 'foot' || room.open);
        // Else by the wall further off: by the nearer one it would only cut a corner
        if (isOpen) return other;
        return start.x < 0.5 ? 'right' : 'left';
    };
    const to = { across, back: () => from, any: () => drawEdge(random, habit.edges, room.open) }[way.leaves]();
    return { stops: [start, ...stops, stop(...anywhere(), to)], pace: within(random, way.pace) };
}

/** Where a stop is in this room. */
function placeOf({ x, y, out }: Stop, { width, height, top, bottom, beyond }: Room): { x: number; y: number } {
    const [across, down] = [x * width, top + y * (bottom - top)];
    if (out === 'left') return { x: -beyond, y: down };
    if (out === 'right') return { x: width + beyond, y: down };
    if (out === 'foot') return { x: across, y: height + beyond };
    if (out === 'top') return { x: across, y: -beyond };
    return { x: across, y: down };
}

/** What it is doing since it was touched: for how long, how far into it, how many turns it makes, one way or the other,
 * and which way it is off. */
interface Doing {
    held: Posture | undefined;
    took: number;
    time: number;
    spins: number;
    pulses: number;
    hurry: number;
    dash: { x: number; y: number };
    bubbles: number;
    blown: number;
}

/** Starts what it does: for a creature that darts away this way, backward that way, at so many times this speed. */
function startDoing(
    { seconds, held, dash, spins, glow, hurry, bubbles }: Reaction,
    random: Random,
    { away, back, speed }: { away: readonly [number, number]; back: number; speed: number }
): Doing {
    const far = Math.hypot(...away) || 1;
    const ways = { back: [back, -0.25], up: [0, -1], down: [0, 1], away: [away[0] / far, away[1] / far] } as const;
    const fast = dash ? within(random, dash.pace) * speed : 0;
    const [x, y] = ways[dash?.way ?? 'up'];
    return {
        held: held && drawHeld(random, held),
        took: within(random, seconds),
        time: 0,
        spins: spins ? drawCount(random, spins) * drawOne(random, [-1, 1] as const) : 0,
        pulses: glow ? drawCount(random, glow) : 0,
        hurry: hurry ? within(random, hurry) : 1,
        dash: { x: x * fast, y: y * fast },
        bubbles: bubbles ? drawCount(random, bubbles) : 0,
        blown: 0
    };
}

/** What this one is like beside others of its kind (Habit, OWN). */
const drawOwn = (random: Random, habit: Habit) => ({
    beat: within(random, habit.beat),
    swayed: within(random, habit.sway),
    surge: within(random, habit.surge),
    follows: within(random, habit.follows),
    turns: within(random, OWN.turns),
    bobs: within(random, OWN.bobs),
    steers: within(random, OWN.steers),
    settles: within(random, OWN.settles),
    idles: within(random, OWN.idles),
    drifts: within(random, OWN.drifts)
});

/** A creature of these habits setting off through this room, all of it drawn with `random`. */
export function startCrossing(habit: Habit, random: Random, room: Waters, trail: Trail): Crossing {
    const isAhead = habit.looks === 'ahead';
    const { stops, pace } = drawWay(random, habit, room);
    const [least, most] = SCREEN.times;
    const times = clamp(Math.sqrt(room.width / SCREEN.width), least, most);
    const speed = within(random, habit.speed) * pace * times;
    const { beat, swayed, surge, follows, turns, bobs, steers, settles, idles, drifts } = drawOwn(random, habit);
    let patience = within(random, OWN.patience);
    const own = habit.glows && random() < habit.glows.chance ? within(random, habit.glows.by) : 0;
    let at = 1;
    let { x, y } = placeOf(stops[0]!, room);
    let [goX, goY] = [0, 0];
    let [stroke, sway, bob] = [random(), random(), random()];
    let rest = 0;
    let posture = stops[1]!.going;
    // Which way it looks, from -1 to 1, on its way to the one or the other
    let look = isAhead ? Math.sign(placeOf(stops[1]!, room).x - x) || 1 : drawOne(random, [-1, 1] as const);
    let toward = look;
    let doing: Doing | undefined;
    let last: Reaction | undefined;
    let glow = own;
    let isOver = false;

    /** How far it leans the way it goes. */
    const heading = () => {
        const fast = Math.hypot(goX, goY);
        const share = Math.min(1, fast / speed) * follows;
        return isAhead
            ? Math.atan2(goY, Math.abs(goX) + 0.4 * speed) * share
            : Math.atan2(goX, Math.max(-goY, 0.35 * fast) || 1) * share;
    };
    const react = (seconds: number) => {
        if (!doing) return;
        doing.time += seconds;
        const far = Math.min(1, doing.time / doing.took);
        // Its bubbles come one after another, well before it is done
        while (doing.blown < doing.bubbles && far > (doing.blown + 0.5) / (doing.bubbles + 1)) {
            trail.bubble(x, y, isAhead ? look : 0);
            doing.blown++;
        }
        glow = own + (1 - own) * Math.sin(Math.PI * far * doing.pulses) ** 2;
        if (far === 1) doing = undefined;
    };

    return {
        get x() {
            return x;
        },
        get y() {
            return y;
        },
        get glow() {
            return glow;
        },
        get isOver() {
            return isOver;
        },
        get moment() {
            const shown = Math.sin((look * Math.PI) / 2);
            const facing = Math.sign(shown || toward) * Math.max(THINNEST, Math.abs(shown));
            const spun = doing ? doing.spins * TURN * smooth(doing.time / doing.took) : 0;
            return {
                ...posture,
                stroke,
                sway,
                facing,
                tilt: (posture.tilt + heading()) * (isAhead ? facing : 1) + spun
            };
        },
        step(seconds, now, isSpeaking = false, flow = 0) {
            if (isOver || !(seconds > 0)) return;
            patience -= seconds;
            if (patience < 0 && at < stops.length - 1) [at, rest] = [stops.length - 1, 0];
            const next = stops[at]!;
            const goal = placeOf(next, now);
            const [offX, offY] = [goal.x - x, goal.y - y];
            const far = Math.hypot(offX, offY);
            react(seconds);

            // How fast it means to go, and where
            const beats = pushAt(stroke) * 2.3 * surge + (1 - surge);
            const slowed = next.rest > 0 ? Math.min(1, far / (speed * SLOWS)) : 1;
            const means = rest > 0 ? 0 : speed * slowed * beats * (isSpeaking ? SPEAKING : 1);
            let [toX, toY] = far > 0 ? [(offX / far) * means, (offY / far) * means] : [0, 0];
            if (doing) {
                const left = 1 - doing.time / doing.took;
                const { x: dashX, y: dashY } = doing.dash;
                // Not out of the water it swims in, up or down
                const isHeld = dashY < 0 ? y < now.top : y > now.bottom;
                [toX, toY] = [toX * 0.3 + dashX * left, toY * 0.3 + (isHeld ? 0 : dashY * left)];
            }
            const takes = eased(seconds, doing ? steers * 3 : steers);
            goX += (toX - goX) * takes;
            goY += (toY - goY) * takes;
            x += (goX + drifts * flow) * seconds;
            y += (goY + Math.sin(TURN * bob) * bobs) * seconds;

            // There: a rest, or on to the next; gone past an edge, for good
            if (rest > 0) {
                rest -= doing ? 0 : seconds;
                if (rest <= 0) at++;
            } else if (far < NEAR + (next.out ? 0 : next.rest > 0 ? -NEAR / 2 : speed * CUTS)) {
                if (next.out) isOver = true;
                else if (next.rest > 0) ({ rest } = next);
                else at++;
            }

            // Its strokes, slower at rest, and what trails
            const hurry = (rest > 0 ? idles : Math.sqrt(pace)) * (doing?.hurry ?? 1);
            stroke = (stroke + (seconds / beat) * hurry) % 1;
            sway = (sway + (seconds / swayed) * Math.sqrt(hurry)) % 1;
            bob = (bob + seconds / (swayed * 1.3)) % 1;

            // How it holds itself, a little at a time
            const held = doing?.held ?? (rest > 0 ? next.resting : next.going);
            const settling = eased(seconds, doing ? settles * 2.5 : settles);
            posture = Object.fromEntries(
                PARTS.map((part) => [part, posture[part] + (held[part] - posture[part]) * settling])
            ) as unknown as Posture;

            // It looks the way it goes, but not as it darts off backward
            if (isAhead && !doing && rest <= 0 && Math.abs(offX) > ASIDE) toward = Math.sign(offX);
            look += Math.min(Math.abs(toward - look), (2 * seconds) / turns) * Math.sign(toward - look);
        },
        touch(from) {
            if (doing || isOver) return false;
            // Not the same twice running, if it knows another
            const others = habit.reactions.filter((reaction) => reaction !== last);
            const reaction = drawWeighted(random, others.length > 0 ? others : habit.reactions);
            last = reaction;
            doing = startDoing(reaction, random, {
                away: [x - from.x, y - from.y],
                back: -Math.sign(look || 1),
                speed: within(random, habit.speed) * times
            });
            if (reaction.ink) trail.ink(x, y);
            if (reaction.dye) trail.dye();
            return true;
        }
    };
}
