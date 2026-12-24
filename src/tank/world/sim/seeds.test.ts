import { describe, expect, it } from 'vitest';
import {
    STEP,
    addFish,
    advance,
    createWorld,
    full,
    hold,
    isOut,
    leaveBy,
    pinchNews,
    release,
    removeFish,
    resize,
    ripple,
    scatter,
    setVents,
    settleWorld,
    tap
} from '../sim.ts';
import type { Depth, Launch, Swimmer, Tank, World } from '../sim.ts';

// The world pinned frame by frame: a few seeds, every way in and out, the visitor's events, run for a while. Each
// frame's state is hashed; a change in what the world draws, or in what order, changes a hash.

/** A tank with a bar and sand, so bubbles pop at the bar's foot and crumbs rest on the sand. */
const TANK: Tank = {
    left: 40,
    right: 1400,
    top: 120,
    bottom: 700,
    surface: 30,
    bar: { left: 900, right: 1300, bottom: 60 },
    sand: { left: 0, step: 10, tops: Array.from({ length: 150 }, (_, i) => 720 + (i % 7) * 3) }
};
/** The same tank with no sand drawn yet: crumbs rest a little under the fish's lowest line. */
const BARE: Tank = { left: 40, right: 1400, top: 120, bottom: 700, surface: 30, bar: TANK.bar };
/** The same tank, narrower and lower: a turned phone. */
const SMALL: Tank = { ...TANK, right: 700, bottom: 560, sand: { left: 0, step: 10, tops: [600, 610, 620] } };

/** The ways in, one fish each. */
const LAUNCHES: readonly Launch[] = [
    { way: 'at', nose: 300, middle: 400, facing: 'right', speed: 20 },
    { way: 'in', middle: 300, facing: 'left', beyond: 30, after: 1 },
    { way: 'dive', middle: 450, facing: 'right', across: 0.2, took: 1.5, nose: 30, bubbles: 4 },
    { way: 'fall', middle: 500, facing: 'left', across: 0.6, took: 1.5, nose: 30, bubbles: 3, height: 200, fell: 0.8 },
    { way: 'rise', middle: 350, facing: 'right', across: 0.4, took: 2, nose: 20 }
];

/** Frame times the page might give, a long gap among them: the world plays them in whole steps. */
const FRAMES = [STEP, 1 / 45, 1 / 144, STEP, 1 / 30, 0.3, STEP / 3, STEP] as const;

/** Every value the world keeps of a fish, in one order. */
function stateOf(fish: Swimmer) {
    return [
        fish.id,
        fish.x,
        fish.y,
        fish.facing,
        fish.width,
        fish.height,
        fish.reach,
        fish.speed,
        fish.turn,
        fish.turning,
        fish.lane,
        fish.line,
        fish.bob,
        fish.phase,
        fish.marked,
        fish.nextBubble,
        fish.dash,
        fish.going,
        fish.rest,
        fish.beat,
        fish.pace,
        fish.stride,
        fish.drive,
        fish.moods,
        fish.move.now,
        fish.move.next,
        fish.lift,
        fish.roam.now,
        fish.roam.next,
        fish.pitch,
        fish.dive,
        fish.exit,
        fish.eating.hunger,
        fish.eating.meal,
        fish.eating.home,
        fish.eating.gulp,
        fish.eating.sated
    ];
}

/** Everything in the world but its random, in one string. */
function snapshot(world: World): string {
    return JSON.stringify([
        world.t,
        world.pending,
        world.held,
        world.fish.map(stateOf),
        world.bubbles,
        world.vents,
        world.ripples,
        world.bubbleId,
        world.crumbs,
        world.pinches.map(({ id, t0, sought }) => [id, t0, [...sought]]),
        world.crumbId,
        world.pinchId
    ]);
}

/** A 53-bit hash of a string (cyrb53), as hex. */
function hash(text: string, h1 = 0xde_ad_be_ef, h2 = 0x41_c6_ce_57): string {
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ code, 2_654_435_761);
        h2 = Math.imul(h2 ^ code, 1_597_334_677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2_246_822_507) ^ Math.imul(h2 ^ (h2 >>> 13), 3_266_489_909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2_246_822_507) ^ Math.imul(h1 ^ (h1 >>> 13), 3_266_489_909);
    return (4_294_967_296 * (2_097_151 & h2) + (h1 >>> 0)).toString(16);
}

/** The visitor's events, by frame: taps, a hold, pinches, a resize, a pause, the fish swapped out their ways. */
function events(world: World, frame: number, news: number[]): void {
    const [first, second, third] = world.fish;
    if (frame === 40) tap(world, 400, 350);
    if (frame === 60 && first) hold(world, first.id);
    if (frame === 90) ripple(world, 700, 200);
    if (frame === 120 && first) release(world, first.id);
    if (frame === 130 && second) hold(world, second.id);
    if (frame === 150) scatter(world, 500);
    if (frame === 170) scatter(world, 1000);
    if (frame === 200) tap(world, 900, 500);
    if (frame === 260) resize(world, SMALL);
    if (frame === 330) resize(world, TANK);
    if (frame === 400) scatter(world, 300);
    if (frame === 420) settleWorld(world);
    if (frame === 500 && second) release(world, second.id);
    if (frame === 520 && first) leaveBy(world, first, { way: 'side', beyond: 30 });
    if (frame === 540 && second) leaveBy(world, second, { way: 'up', took: 2, nose: 25 });
    if (frame === 560 && third) leaveBy(world, third, { way: 'down', took: 2.5, nose: 20 });
    if (frame === 580 && world.fish[3]) leaveBy(world, world.fish[3], { way: 'fade' });
    for (const fish of world.fish) if (isOut(world, fish)) removeFish(world, fish.id);
    news.push(...pinchNews(world).map(({ fish }) => fish));
}

/** The fish held as they are swapped out, each its way, and pinch after pinch till the water holds MAX_CRUMBS: what
 * each pinch dropped, and whether the water was full then, go in `dropped`. */
function crowded(dropped: (number | boolean)[]) {
    return (world: World, frame: number, news: number[]): void => {
        const [first, second, third, fourth, fifth] = world.fish;
        if (frame === 30 && first) hold(world, first.id);
        if (frame >= 40 && frame <= 110 && frame % 10 === 0)
            dropped.push(scatter(world, 200 + 15 * frame), full(world));
        if (frame === 120 && first) leaveBy(world, first, { way: 'side', beyond: 30 });
        if (frame === 125 && second) hold(world, second.id);
        if (frame === 126 && second) leaveBy(world, second, { way: 'up', took: 2, nose: 25 });
        if (frame === 130 && third) hold(world, third.id);
        if (frame === 131 && third) leaveBy(world, third, { way: 'down', took: 2.5, nose: 20 });
        if (frame === 140 && fourth) hold(world, fourth.id);
        if (frame === 141 && fourth) removeFish(world, fourth.id);
        if (frame === 150 && fifth) hold(world, fifth.id);
        if (frame === 151 && fifth) leaveBy(world, fifth, { way: 'fade' });
        if (frame === 900) dropped.push(scatter(world, 700), full(world));
        for (const fish of world.fish) if (isOut(world, fish)) removeFish(world, fish.id);
        news.push(...pinchNews(world).map(({ fish }) => fish));
    };
}

/** Runs a world of this seed in `tank`: fish of every plane, the newest marked, then one let in each way; `visit`
 * plays the visitor's events. One hash per frame. */
function run(
    seed: number,
    frames: number,
    tank = TANK,
    visit = events
): { hashes: string; news: number[]; fish: number } {
    const world = createWorld(seed, tank);
    setVents(world, [
        { x: 200, y: 700 },
        { x: 800, y: 710 }
    ]);
    for (let i = 0; i < 9; i++) {
        const depth = (i % 3) as Depth;
        addFish(world, { id: `seed${seed}-fish${i}`, width: 60 + 10 * i, height: 14 + 2 * depth, count: 6 + i, depth });
    }
    addFish(world, { id: `seed${seed}-new`, width: 90, height: 18, count: 9, depth: 2, marked: true });
    LAUNCHES.forEach((from, i) =>
        addFish(world, { id: `seed${seed}-in${i}`, width: 70, height: 16, count: 7, depth: 1 }, from)
    );
    const news: number[] = [];
    let hashes = hash(snapshot(world));
    for (let frame = 0; frame < frames; frame++) {
        advance(world, FRAMES[frame % FRAMES.length]!);
        visit(world, frame, news);
        hashes = hash(hashes + snapshot(world));
    }
    return { hashes, news, fish: world.fish.length };
}

// Long runs, every frame hashed: a few seconds each, more on a busy machine than the default 5 allow; 10 still catches
// a real slowdown
describe('the world, frame by frame', { timeout: 10_000 }, () => {
    it('gives the same world for the same seed, as pinned', () => {
        const runs = [1, 2, 3, 42, 2026].map((seed) => run(seed, 2400));
        expect(runs).toMatchInlineSnapshot(`
          [
            {
              "fish": 14,
              "hashes": "10db15dcbc2f0c",
              "news": [
                0,
                3,
                2,
              ],
            },
            {
              "fish": 14,
              "hashes": "1b02d5ba855662",
              "news": [
                4,
                1,
                1,
              ],
            },
            {
              "fish": 14,
              "hashes": "8c9eaf630e0ce",
              "news": [
                3,
                2,
                1,
              ],
            },
            {
              "fish": 14,
              "hashes": "1e9f524939555b",
              "news": [
                2,
                3,
                0,
              ],
            },
            {
              "fish": 14,
              "hashes": "ed8afdcef08d2",
              "news": [
                4,
                4,
                2,
              ],
            },
          ]
        `);
    });

    it('gives the same world for the same seed, as pinned: the crumbs at their cap, no sand, held fish swapped out', () => {
        const runs = [7, 99, 2027].map((seed) => {
            const dropped: (number | boolean)[] = [];
            return Object.assign(run(seed, 1500, BARE, crowded(dropped)), { dropped });
        });
        expect(runs).toMatchInlineSnapshot(`
          [
            {
              "dropped": [
                3,
                false,
                3,
                false,
                6,
                false,
                7,
                false,
                3,
                false,
                2,
                true,
                0,
                true,
                0,
                true,
                4,
                false,
              ],
              "fish": 13,
              "hashes": "ea5c3395198e7",
              "news": [
                4,
                1,
                0,
                1,
                0,
                0,
                4,
              ],
            },
            {
              "dropped": [
                7,
                false,
                3,
                false,
                7,
                false,
                7,
                true,
                0,
                true,
                0,
                true,
                0,
                true,
                0,
                true,
                6,
                false,
              ],
              "fish": 13,
              "hashes": "1ccee1b64f9fb2",
              "news": [
                4,
                0,
                0,
                1,
                2,
              ],
            },
            {
              "dropped": [
                7,
                false,
                4,
                false,
                4,
                false,
                4,
                false,
                5,
                true,
                0,
                true,
                0,
                true,
                0,
                true,
                6,
                false,
              ],
              "fish": 13,
              "hashes": "1b28dabb6f7c31",
              "news": [
                0,
                3,
                0,
                0,
                0,
                1,
              ],
            },
          ]
        `);
    });
});
