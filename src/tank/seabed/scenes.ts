// The seabed's scenes (docs/adr/0028-the-seabed-is-drawn-at-random.md): a reef, a coral garden and a wreck, each a
// group of pieces that belong together. A scene is measured first, then placed where the composer spreads it
// (compose.ts); placing it lays its still pieces on the ground and lists its living things. Pure: no page.
import { between, drawOne, shuffled } from '../sim.ts';
import type { Budget, Range } from './budget.ts';
import type { Seabed } from './compose.ts';
import { tinted, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import type { Ground } from './ground.ts';
import { anchor, bottle, brain, bush, fan, grass, rock, scallop, starfish, tubes } from './pieces.ts';
import { clam, PLUME, seahorse } from './creatures.ts';

type Random = () => number;

/** What a scene lays its pieces with: the ground, the floor's random and the hues' own, the budget, and the floor's
 * lists of living things. */
export interface Lay {
    ground: Ground;
    random: Random;
    paint: Random;
    budget: Budget;
    seabed: Seabed;
}

export interface Scene {
    /** Its width, in columns. */
    width: number;
    /** Lays it down from this column. */
    place(col: number): void;
}

/** The corals a garden draws from, each at most once; a new one joins the list here. */
const CORALS = [brain, bush, fan, tubes] as const;
/** How far a coral's polyps stray from its hue, in degrees either side. */
const POLYP_SPREAD = 25;

/** A number drawn within a range. */
function within(random: Random, { least, most }: Range): number {
    return between(random, least, most);
}

/** A hue, drawn from the hues' own sequence. */
function hue({ paint }: Lay): number {
    return Math.floor(paint() * 360);
}

/** A living thing standing here, still until the composer lets it move. */
function alive(lay: Lay, col: number, row: number) {
    return { col, row, moves: false, tempo: lay.random() };
}

/** Worms on whatever is under them: a tube each, two columns apart, its plume a living thing of its own. */
function worms(lay: Lay, col: number, count: number): void {
    const { ground, random } = lay;
    const shade = hue(lay);
    for (let i = 0; i < count; i++) {
        const x = col + 2 * i;
        const foot = ground.highest(x, 1);
        const tall = 1 + Math.floor(random() * 2);
        ground.stamp(
            Array.from({ length: tall }, () => [{ ch: '|', cls: 'worm' }]),
            x,
            foot,
            true
        );
        lay.seabed.plumes.push({
            ...alive(lay, x, foot + tall),
            ch: drawOne(random, PLUME.out),
            hue: (shade + (i - 1) * 20 + 360) % 360
        });
    }
}

/** A coral of the garden's list, in a hue of its own. */
function coral(lay: Lay, make: (random: Random, size: number) => Sprite, size: number): Sprite {
    return tinted(make(lay.random, size), hue(lay), lay.paint, POLYP_SPREAD);
}

/** A tuft of grass at the sand line under it, a living thing: it may sway. */
function tuft(lay: Lay, col: number, sprite: Sprite): void {
    lay.ground.settle(col, widthOf(sprite));
    lay.seabed.grass.push({ ...alive(lay, col, lay.ground.surface(col)), sprite });
}

/** An anemone on the sand at this column, in hues of its own: bubbles rise from it (src/tank/tank.ts). */
export function anemone(lay: Lay, col: number): void {
    lay.ground.settle(col - 1, 3);
    lay.seabed.anemones.push({ ...alive(lay, col, lay.ground.surface(col)), hue: hue(lay), tip: hue(lay) });
}

/** The open sand a snail creeps on, in columns: its width and two more. */
const SNAIL_ROOM = 9;

/** A reef: a rock, now and then a smaller one against it, kelp behind it, worms or a small coral on its top, an
 * anemone at one foot and grass at the other, a snail beyond it now and then; maybe a cave with eyes in it, a
 * seahorse in the kelp. Each of its parts is drawn before it is measured, so it takes the width it says. */
export function reef(lay: Lay): Scene {
    const { ground, random, budget, seabed } = lay;
    const main = rock(random, within(random, budget.rock), random() < budget.chance.cave);
    const width = widthOf(main.sprite);
    const side = random() < budget.chance.sideRock ? rock(random, between(random, 0, 0.25), false) : undefined;
    const sideLeft = random() < 0.5;
    // The side rock leans three columns into the main one
    const sideWidth = side ? widthOf(side.sprite) - 3 : 0;
    const rocks = width + sideWidth;
    const tufts = grass(random, random());
    const snail = random() < budget.chance.snail;
    const anemoneLeft = random() < 0.5;
    // The anemone's side, and the other: grass against the rock, the snail beyond it
    const grassRoom = widthOf(tufts) + 2 + (snail ? SNAIL_ROOM : 0);
    const before = anemoneLeft ? budget.reefMargin : grassRoom;
    const after = anemoneLeft ? grassRoom : budget.reefMargin;
    return {
        width: before + rocks + after,
        place(col) {
            // The rocks on one patch of level sand, the main one's foot on it
            const start = col + before;
            const end = start + rocks;
            ground.settle(start, rocks);
            const left = start + (side && sideLeft ? sideWidth : 0);
            const foot = ground.surface(left);
            for (let i = 0, n = Math.round(within(random, budget.kelp)); i < n; i++)
                seabed.kelp.push({
                    ...alive(lay, left + Math.round(between(random, 3, width - 3)), foot + 1),
                    height: Math.round(within(random, budget.kelp.height))
                });
            ground.stamp(main.sprite, left, foot);
            seabed.rocks.push({ col: left, row: foot, profile: main.profile });
            if (main.cave && random() < budget.chance.eyes)
                seabed.eyes.push(alive(lay, left + main.cave.col + Math.floor((main.cave.width - 2) / 2), foot + 1));
            if (side) {
                const at = sideLeft ? start : left + width - 3;
                ground.stamp(side.sprite, at, foot);
                seabed.rocks.push({ col: at, row: foot, profile: side.profile });
            }
            // On its top, round its peak: worms, or a coral on a narrow foot
            const peak = left + main.profile.indexOf(Math.max(...main.profile));
            if (random() < budget.chance.worms) {
                const count = 2 + Math.round(random() * 2);
                worms(lay, peak - count + Math.round(between(random, -2, 2)), count);
            } else {
                const small = coral(lay, drawOne(random, [bush, fan] as const), 0);
                const smallWidth = widthOf(small);
                const at = peak - Math.floor(smallWidth / 2);
                ground.stamp(small, at, ground.highest(at + 1, smallWidth - 2), true);
            }
            // At its feet
            anemone(lay, anemoneLeft ? col + 2 : end + 2);
            const grassAt = anemoneLeft ? end + 1 : start - 1 - widthOf(tufts);
            tuft(lay, grassAt, tufts);
            if (snail) {
                const at = anemoneLeft ? grassAt + widthOf(tufts) + 1 : col + 1;
                ground.settle(at, SNAIL_ROOM);
                seabed.snails.push(alive(lay, at, ground.surface(at)));
            }
            // In the last stalk, clear of the rock and what stands on it, under the stalk's top
            const stalk = seabed.kelp.at(-1);
            if (stalk && random() < budget.chance.seahorse) {
                const horse = seahorse();
                const row = Math.max(
                    stalk.row + 3 + Math.floor(random() * 4),
                    ground.highest(stalk.col + 1, widthOf(horse)) + 1
                );
                if (row + horse.length <= stalk.row + stalk.height)
                    seabed.seahorses.push(alive(lay, stalk.col + 1, row));
            }
        }
    };
}

/** A coral garden: a few corals of different kinds side by side, the tallest in the middle, grass at its edges. */
export function garden(lay: Lay): Scene {
    const { ground, random, budget } = lay;
    const count = Math.round(within(random, budget.garden));
    const corals = shuffled(CORALS, random)
        .slice(0, count)
        .map((make) => coral(lay, make, within(random, budget.garden.size)))
        .toSorted((a, b) => a.length - b.length);
    // Tallest in the middle: the others alternately to its left and right
    const ordered: Sprite[] = [];
    corals.forEach((sprite, i) => (i % 2 ? ordered.unshift(sprite) : ordered.push(sprite)));
    const edges = [
        random() < 0.7 ? grass(random, random() * 0.6) : undefined,
        random() < 0.4 ? grass(random, 0) : undefined
    ];
    const width = [...ordered, ...edges.filter((sprite) => sprite !== undefined)].reduce(
        (sum, sprite) => sum + widthOf(sprite) + 1,
        1
    );
    return {
        width,
        place(col) {
            // All on one patch of level sand
            ground.settle(col + 1, width - 2);
            let at = col + 1;
            if (edges[0]) {
                tuft(lay, at, edges[0]);
                at += widthOf(edges[0]) + 1;
            }
            for (const sprite of ordered) {
                const spriteWidth = widthOf(sprite);
                ground.stamp(sprite, at, ground.surface(at));
                at += spriteWidth + 1;
            }
            if (edges[1]) tuft(lay, at, edges[1]);
        }
    };
}

/** A wreck: a bottle with a message half sunk in the sand, or an anchor; a clam or a scallop beside it, a starfish. */
export function wreck(lay: Lay): Scene {
    const { ground, random, budget, seabed } = lay;
    const isBottle = random() < budget.chance.bottle;
    const thing = isBottle ? bottle(random) : anchor(random);
    const shell = random() < budget.chance.clam ? 'clam' : random() < budget.chance.scallop ? 'scallop' : undefined;
    const star = random() < 0.5;
    const shellWidth = shell === 'clam' ? widthOf(clam().open) : shell === 'scallop' ? widthOf(scallop()) : 0;
    const width = 2 + (star ? 3 : 0) + widthOf(thing) + (shell ? shellWidth + 2 : 0) + 2;
    return {
        width,
        place(col) {
            // All on one patch of level sand
            ground.settle(col + 1, width - 2);
            let at = col + 2;
            if (star) {
                ground.stamp(starfish(), at, ground.surface(at));
                at += 3;
            }
            // A bottle sinks by its bottom row: its middle lies on the sand line
            ground.stamp(isBottle ? thing.slice(0, -1) : thing, at, ground.surface(at));
            at += widthOf(thing) + 2;
            if (shell === 'clam') seabed.clams.push(alive(lay, at, ground.surface(at)));
            else if (shell === 'scallop') ground.stamp(scallop(), at, ground.surface(at));
        }
    };
}
