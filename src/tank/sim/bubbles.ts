// The bubbles: blown by the fish and let out by the floor's vents, rising, swaying and growing, popping at the
// surface.
import { between, drawUpTo } from '../chance.ts';
import type { Random } from '../chance.ts';
import { GLYPHS, glyph } from '../glyphs.ts';
import { STEP } from './place.ts';
import type { Bubble, Tank, World } from './types.ts';

/** Bubbles at once, at most; the ordinary ones stop short, so the newest fish's stream always finds room. */
const MAX_BUBBLES = 30;
const ORDINARY_BUBBLES = 20;
/** How long a popped bubble's star shows, in seconds. */
const POP_TIME = 0.18;

/** Seconds to a fish's next bubble: the newest blows a stream, the others one now and then. */
export function bubbleWait(marked: boolean, random: () => number): number {
    return marked ? between(random, 0.6, 1.4) : between(random, 6, 18);
}

/** A bubble's looks: four round things, from one of the three smallest up a step or two each time, as far as the
 * family leaves room, then a star. */
export function bubbleLooks(random: Random): string {
    const round = Array.from(GLYPHS.round);
    const sizes = [Math.floor(random() * 3)];
    while (sizes.length < 4) {
        // Room for the steps still to come
        const most = round.length - 1 - sizes.at(-1)! - (3 - sizes.length);
        sizes.push(sizes.at(-1)! + Math.min(most, 1 + Math.floor(random() * 2)));
    }
    return sizes.map((size) => round[size]).join('') + glyph(random, GLYPHS.star);
}

/** Lets out a bubble, unless the tank holds enough already, its looks drawn from `random`: the fish's or the vents'.
 * Drawn either way, so how many bubbles the vents have out never changes what the fish draw next. */
export function blow(world: World, x: number, y: number, marked: boolean, random: Random): void {
    const looks = bubbleLooks(random);
    const glow = random();
    const rise = between(random, 34, 52);
    const phase = between(random, 0, 2 * Math.PI);
    if (world.bubbles.length >= (marked ? MAX_BUBBLES : ORDINARY_BUBBLES)) return;
    world.bubbles.push({
        id: world.bubbleId++,
        x,
        y,
        glyph: looks[0]!,
        looks,
        glow,
        marked,
        from: y,
        life: 0,
        rise,
        phase,
        popping: undefined
    });
}

/** The floor's anemones and chests: each lets out a burst of one to four bubbles now and then, the first anywhere in
 * its first wait and a half, so the tank never opens on every one at once. */
export function setVents(world: World, spots: readonly { x: number; y: number }[]): void {
    world.vents = spots.map(({ x, y }) => {
        const every = between(world.ventRandom, 2.2, 4.2);
        return { x, y, every, next: between(world.ventRandom, 0, 1.5 * every) };
    });
}

/** Which of its looks a bubble shows, risen this far to the surface, 0 to 1: the first ends a little past a tenth. */
function bubbleStage(risen: number): number {
    if (risen < 0.12) return 0;
    if (risen < 0.4) return 1;
    if (risen < 0.75) return 2;
    return 3;
}

/** Where a bubble at this x pops: at the surface, or at the foot of the bar's controls above it. */
export function surfaceAt({ surface, bar }: Tank, x: number): number {
    return bar && x >= bar.left && x <= bar.right ? Math.max(surface, bar.bottom) : surface;
}

/** Moves a bubble up, swaying; false once it has popped and gone. */
function moveBubble(world: World, bubble: Bubble): boolean {
    if (bubble.popping !== undefined) {
        bubble.popping -= STEP;
        return bubble.popping > 0;
    }
    bubble.life += STEP;
    bubble.y -= bubble.rise * (1 + bubble.life * 0.08) * STEP;
    bubble.x += Math.sin(bubble.life * 3 + bubble.phase) * 24 * STEP;
    const surface = surfaceAt(world.tank, bubble.x);
    if (bubble.y <= surface) {
        bubble.glyph = bubble.looks.at(-1)!;
        bubble.popping = POP_TIME;
    } else bubble.glyph = bubble.looks[bubbleStage((bubble.from - bubble.y) / (bubble.from - surface))]!;
    return true;
}

/** Each vent's wait runs down; one done lets out a burst of one to four bubbles, from its own sequence. */
export function blowVents(world: World): void {
    for (const vent of world.vents) {
        vent.next -= STEP;
        if (vent.next > 0) continue;
        vent.next = vent.every * (0.5 + world.ventRandom());
        const burst = 1 + drawUpTo(world.ventRandom, 3);
        for (let k = 0, y = vent.y; k < burst; k++, y -= between(world.ventRandom, 10, 20))
            blow(world, vent.x + world.ventRandom() * 6, y, false, world.ventRandom);
    }
}

/** Moves every bubble on; one popped and gone leaves the world. */
export function riseBubbles(world: World): void {
    world.bubbles = world.bubbles.filter((bubble) => moveBubble(world, bubble));
}
