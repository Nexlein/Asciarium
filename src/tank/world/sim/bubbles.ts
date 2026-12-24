// The bubbles: blown by the fish and let out by the floor's vents, rising, swaying and growing, popping at the
// surface.
import { between, drawCount, within } from '../chance.ts';
import type { Random } from '../chance.ts';
import { GLYPHS, glyph } from '../glyphs.ts';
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

/** A bubble, each drawn as it is let out: how fast it rises, in pixels a second, and how much faster for each second
 * it has risen (a share of its rise); how quickly it sways, in radians a second, and how fast across at most, in pixels
 * a second. The seconds between a fish's bubbles: the newest fish's stream, the others' now and then, the owner's as it
 * comes in. Its looks, as places in the round family (GLYPHS.round): the first, and each step up to the next; how much
 * later than STAGES it shows each next one, a share of its way up, so a stream of bubbles never grows in step. */
const BUBBLE = {
    rise: [34, 52],
    speedUp: [0.05, 0.11],
    swayRate: [2, 4],
    swayAcross: [18, 30],
    wait: { stream: [0.6, 1.4], now: [6, 18], fanfare: [0.04, 0.16] },
    looks: { first: [0, 2], step: [1, 2] },
    late: [-0.08, 0.08]
} as const;

/** How far a bubble has risen to the surface, 0 to 1, when it shows its second, third and last look, its own `late`
 * added. */
const STAGES = [0.12, 0.4, 0.75] as const;

/** The floor's vents (anemones and chests): seconds between two bursts, drawn per vent; the first anywhere in `first`
 * of its wait, each next in `next` of it; how many bubbles a burst lets out, how far apart up, and how far right of
 * the vent each may start, in pixels. */
const VENTS = {
    every: [2.2, 4.2],
    first: [0, 1.5],
    next: [0.5, 1.5],
    burst: [1, 4],
    apart: [10, 20],
    stray: [0, 6]
} as const;

/** Where a fish blows its bubbles from, in pixels: past its head, `behind` left of its left edge when it faces left
 * (a bubble's x is its left edge), `up` above its top. */
const MOUTH = { behind: 8, up: 2 } as const;

/** How many gold bubbles rise as the owner's fish comes in, one after another, from anywhere along its back. */
export const FANFARE = [10, 20] as const;

/** Seconds to a fish's next bubble: the newest blows a stream, the others one now and then, the owner's one right after
 * another as it comes in. */
export function bubbleWait({ marked, fanfare }: Pick<Swimmer, 'marked' | 'fanfare'>, random: () => number): number {
    return within(random, BUBBLE.wait[fanfare > 0 ? 'fanfare' : marked ? 'stream' : 'now']);
}

/** Where a fish blows a bubble from, heading right or left. */
export function bubbleMouth(fish: { x: number; y: number; width: number }, right: boolean): { x: number; y: number } {
    return { x: right ? fish.x + fish.width : fish.x - MOUTH.behind, y: fish.y - MOUTH.up };
}

/** A bubble's looks: four round things, from one of the three smallest up a step or two each time, as far as the
 * family leaves room, then a star. */
export function bubbleLooks(random: Random): string {
    const round = Array.from(GLYPHS.round);
    const sizes = [drawCount(random, BUBBLE.looks.first)];
    while (sizes.length < 4) {
        // Room for the steps still to come
        const most = round.length - 1 - sizes.at(-1)! - (3 - sizes.length);
        sizes.push(sizes.at(-1)! + Math.min(most, drawCount(random, BUBBLE.looks.step)));
    }
    return sizes.map((size) => round[size]).join('') + glyph(random, GLYPHS.star);
}

/** Whose a bubble is: the newest fish's, the owner's, both or neither; or a touched creature's. */
type Blower = Pick<Bubble, 'marked' | 'gold'> & { touched?: boolean };

/** Lets out a bubble, unless the tank holds enough already, its looks drawn from `random`: the fish's or the vents'.
 * Drawn either way, so how many bubbles the vents have out never changes what the fish draw next. */
export function blow(world: World, x: number, y: number, { marked, gold, touched }: Blower, random: Random): void {
    const looks = bubbleLooks(random);
    const glow = random();
    const rise = within(random, BUBBLE.rise);
    const phase = between(random, 0, 2 * Math.PI);
    const speedUp = within(random, BUBBLE.speedUp);
    const swayRate = within(random, BUBBLE.swayRate);
    const swayAcross = within(random, BUBBLE.swayAcross);
    const late = within(random, BUBBLE.late);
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
        speedUp,
        phase,
        swayRate,
        swayAcross,
        late,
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
    bubble.y -= bubble.rise * (1 + bubble.life * bubble.speedUp) * STEP;
    bubble.x += Math.sin(bubble.life * bubble.swayRate + bubble.phase) * bubble.swayAcross * STEP;
    const surface = surfaceAt(world.tank, bubble.x);
    if (bubble.y <= surface) {
        bubble.glyph = bubble.looks.at(-1)!;
        bubble.popping = POP_TIME;
    } else bubble.glyph = bubble.looks[bubbleStage((bubble.from - bubble.y) / (bubble.from - surface), bubble.late)]!;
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
        for (let k = 0, y = vent.y; k < burst; k++, y -= within(random, VENTS.apart))
            blow(world, vent.x + within(random, VENTS.stray), y, { marked: false, gold: false }, random);
    }
}

/** Moves every bubble on; one popped and gone leaves the world. */
export function riseBubbles(world: World): void {
    world.bubbles = world.bubbles.filter((bubble) => moveBubble(world, bubble));
}
