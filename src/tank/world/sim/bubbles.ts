// The bubbles: blown by the fish and let out by the floor's vents, rising, swaying and growing, popping at the
// surface or, some, on their way.
import { between, drawCount, drawWeighted, within } from '../chance.ts';
import type { Random, Range } from '../chance.ts';
import { GLYPHS, glyph } from '../glyphs.ts';
import { smooth } from '../easing.ts';
import { flowAt } from './currents.ts';
import { STEP } from './place.ts';
import type { Bubble, Swimmer, Tank, World } from './types.ts';

/** Bubbles at once, at most; the ordinary ones stop short, so the newest fish's stream and the owner's gold always find
 * room, both at their longest. Those of a creature the visitor touched (src/tank/passers/) find some past the ordinary
 * ones: they are its answer. */
const MAX_BUBBLES = 50;
const ORDINARY_BUBBLES = 20;
const TOUCHED_BUBBLES = 30;
/** How long a popped bubble's star shows, in seconds. */
const POP_TIME = 0.18;

/** A kind of bubble: how fast it rises, in pixels a second; how quickly it sways, in radians a second, and how fast
 * across at most, in pixels a second; how fast the strongest current carries it, in pixels a second; its looks, as
 * places in the round family (GLYPHS.round), the first and each step up to the next; and how often it comes, against
 * the others, drawn for each visit. */
interface BubbleKind {
    rise: Range;
    swayRate: Range;
    swayAcross: Range;
    carried: Range;
    first: Range;
    step: Range;
    weight: Range;
}

/** The kinds: the usual one; beads, which stay small, rise slowly and hardly sway; and large ones, which wobble up
 * quickly. */
const KINDS: readonly BubbleKind[] = [
    {
        rise: [34, 52],
        swayRate: [2, 4],
        swayAcross: [18, 30],
        carried: [52, 72],
        first: [0, 2],
        step: [1, 2],
        weight: [3, 6]
    },
    {
        rise: [20, 36],
        swayRate: [3, 5.5],
        swayAcross: [6, 18],
        carried: [62, 86],
        first: [0, 1],
        step: [0, 1],
        weight: [1.5, 5]
    },
    {
        rise: [50, 74],
        swayRate: [1.2, 2.4],
        swayAcross: [24, 44],
        carried: [40, 58],
        first: [2, 4],
        step: [1, 2],
        weight: [1, 3.5]
    }
];

/** What any bubble draws as it is let out: how many seconds it takes to get to its rise, then how much faster it goes
 * for each second it has, a share of its rise; how much later than STAGES it shows each next look, a share of its way
 * up, so a stream of bubbles never grows in step; how often it pops on its way, not at the surface, drawn for each
 * visit, and how far up. The seconds between a fish's bubbles: the newest fish's stream, the others' now and then,
 * the owner's as it comes in. */
const BUBBLE = {
    start: [0.3, 1],
    speedUp: [0.05, 0.11],
    late: [-0.08, 0.08],
    early: { share: [0.08, 0.32], at: [0.25, 0.95] },
    wait: { stream: [0.5, 1.7], now: [5, 22], fanfare: [0.04, 0.16] }
} as const;

/** How far a bubble has risen to the surface, 0 to 1, when it shows its second, third and last look, its own `late`
 * added. */
const STAGES = [0.12, 0.4, 0.75] as const;

/** The floor's vents (anemones and chests): seconds between two bursts, drawn per vent; the first anywhere in `first`
 * of its wait, each next in `next` of it; how many bubbles a burst lets out, how far apart up, at least and at most,
 * each burst within a room of its own, and how far right of the vent each may start, in pixels. */
const VENTS = {
    every: [2.2, 6],
    first: [0, 1.5],
    next: [0.4, 1.6],
    burst: [1, 6],
    apart: { least: [6, 14], most: [14, 28] },
    stray: [0, 6]
} as const;

/** Where a fish blows its bubbles from, in pixels: past its head, `behind` left of its left edge when it faces left
 * (a bubble's x is its left edge), `up` above its top. */
const MOUTH = { behind: 8, up: 2 } as const;

/** How many gold bubbles rise as the owner's fish comes in, one after another, from anywhere along its back. */
export const FANFARE = [10, 20] as const;

/** What a visit's bubbles are: how often each kind comes, against the others, and how often one pops on its way. */
export interface Bubbling {
    kinds: readonly { kind: BubbleKind; weight: number }[];
    early: number;
}

export function drawBubbling(random: Random): Bubbling {
    return {
        kinds: KINDS.map((kind) => ({ kind, weight: within(random, kind.weight) })),
        early: within(random, BUBBLE.early.share)
    };
}

/** Seconds to a fish's next bubble: the newest blows a stream, the others one now and then, the owner's one right after
 * another as it comes in. */
export function bubbleWait({ marked, fanfare }: Pick<Swimmer, 'marked' | 'fanfare'>, random: () => number): number {
    return within(random, BUBBLE.wait[fanfare > 0 ? 'fanfare' : marked ? 'stream' : 'now']);
}

/** Where a fish blows a bubble from, heading right or left. */
export function bubbleMouth(fish: { x: number; y: number; width: number }, right: boolean): { x: number; y: number } {
    return { x: right ? fish.x + fish.width : fish.x - MOUTH.behind, y: fish.y - MOUTH.up };
}

/** A bubble's looks: four round things, each as many steps up from the last as its kind draws, the largest of the
 * family at most, then a star. */
export function bubbleLooks(random: Random, { first, step }: Pick<BubbleKind, 'first' | 'step'>): string {
    const round = Array.from(GLYPHS.round);
    const sizes = [drawCount(random, first)];
    while (sizes.length < 4) sizes.push(Math.min(sizes.at(-1)! + drawCount(random, step), round.length - 1));
    return sizes.map((size) => round[size]).join('') + glyph(random, GLYPHS.star);
}

/** Whose a bubble is: the newest fish's, the owner's, both or neither; or a touched creature's. */
type Blower = Pick<Bubble, 'marked' | 'gold'> & { touched?: boolean };

/** Lets out a bubble, unless the tank holds enough already, its looks drawn from `random`: the fish's or the vents'.
 * Drawn either way, so how many bubbles the vents have out never changes what the fish draw next. */
export function blow(world: World, x: number, y: number, { marked, gold, touched }: Blower, random: Random): void {
    const { kinds, early } = world.bubbling;
    const { kind } = drawWeighted(random, kinds);
    const looks = bubbleLooks(random, kind);
    const glow = random();
    const rise = within(random, kind.rise);
    const phase = between(random, 0, 2 * Math.PI);
    const start = within(random, BUBBLE.start);
    const speedUp = within(random, BUBBLE.speedUp);
    const swayRate = within(random, kind.swayRate);
    const swayAcross = within(random, kind.swayAcross);
    const carried = within(random, kind.carried);
    const late = within(random, BUBBLE.late);
    const height = within(random, BUBBLE.early.at);
    const pops = random() < early ? height : 1;
    const most = marked || gold ? MAX_BUBBLES : touched ? TOUCHED_BUBBLES : ORDINARY_BUBBLES;
    if (world.bubbles.length >= most) return;
    world.bubbles.push({
        id: world.bubbleId++,
        x,
        y,
        glyph: looks[0]!,
        looks,
        glow,
        marked,
        gold,
        from: y,
        life: 0,
        rise,
        start,
        speedUp,
        phase,
        swayRate,
        swayAcross,
        carried,
        late,
        pops,
        popping: undefined
    });
}

/** The floor's anemones and chests: each lets out a burst of bubbles now and then (VENTS), the first anywhere in
 * its first wait and a half, so the tank never opens on every one at once. */
export function setVents(world: World, spots: readonly { x: number; y: number }[]): void {
    world.vents = spots.map(({ x, y }) => {
        const every = within(world.ventRandom, VENTS.every);
        return { x, y, every, next: every * within(world.ventRandom, VENTS.first) };
    });
}

/** Which of its looks a bubble shows, risen this far to the surface, 0 to 1, `late` its own: the first ends a little
 * past a tenth, `late` either way. */
function bubbleStage(risen: number, late: number): number {
    const next = STAGES.findIndex((stage) => risen < stage + late);
    return next < 0 ? STAGES.length : next;
}

/** Where a bubble at this x pops: at the surface, or at the foot of the bar's controls above it. */
export function surfaceAt({ surface, bar }: Tank, x: number): number {
    return bar && x >= bar.left && x <= bar.right ? Math.max(surface, bar.bottom) : surface;
}

/** A step of a fish's wait for its next bubble, blown from its mouth, `right` the way it heads; or, of a fanfare, from
 * anywhere along its back, once half of it shows in the water. Far fish blow none: their bubbles would cross the planes
 * in front of them. */
export function breathe(world: World, fish: Swimmer, right: boolean): void {
    const { tank, random } = world;
    const fanfare = fish.fanfare > 0;
    const from = Math.max(fish.x, tank.left);
    const to = Math.min(fish.x + fish.width, tank.right);
    if (fish.depth === 0 || (fanfare && (fish.dive?.fall || to - from < fish.width / 2))) return;
    fish.nextBubble -= STEP;
    if (fish.nextBubble > 0) return;
    const mouth = bubbleMouth(fish, right);
    const x = fanfare ? between(random, from, to) : mouth.x;
    fish.fanfare = Math.max(fish.fanfare - 1, 0);
    fish.nextBubble = bubbleWait(fish, random);
    blow(world, x, mouth.y, fish, random);
}

/** Moves a bubble up, swaying; false once it has popped and gone. */
function moveBubble(world: World, bubble: Bubble): boolean {
    if (bubble.popping !== undefined) {
        bubble.popping -= STEP;
        return bubble.popping > 0;
    }
    bubble.life += STEP;
    const eased = smooth(bubble.life / bubble.start);
    bubble.y -= bubble.rise * eased * (1 + bubble.life * bubble.speedUp) * STEP;
    const swayed = Math.sin(bubble.life * bubble.swayRate + bubble.phase) * bubble.swayAcross;
    bubble.x += (swayed + bubble.carried * flowAt(world, bubble.x)) * STEP;
    const surface = surfaceAt(world.tank, bubble.x);
    const risen = (bubble.from - bubble.y) / (bubble.from - surface);
    if (bubble.y <= surface || risen >= bubble.pops) {
        bubble.glyph = bubble.looks.at(-1)!;
        bubble.popping = POP_TIME;
    } else bubble.glyph = bubble.looks[bubbleStage(risen, bubble.late)]!;
    return true;
}

/** Each vent's wait runs down; one done lets out a burst of bubbles, from its own sequence. */
export function blowVents(world: World): void {
    const random = world.ventRandom;
    for (const vent of world.vents) {
        vent.next -= STEP;
        if (vent.next > 0) continue;
        vent.next = vent.every * within(random, VENTS.next);
        const burst = drawCount(random, VENTS.burst);
        const apart = [within(random, VENTS.apart.least), within(random, VENTS.apart.most)] as const;
        for (let k = 0, y = vent.y; k < burst; k++, y -= within(random, apart))
            blow(world, vent.x + within(random, VENTS.stray), y, { marked: false, gold: false }, random);
    }
}

/** Moves every bubble on; one popped and gone leaves the world. */
export function riseBubbles(world: World): void {
    world.bubbles = world.bubbles.filter((bubble) => moveBubble(world, bubble));
}
