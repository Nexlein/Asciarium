// The seabed's scenes (docs/adr/0028-the-seabed-is-drawn-at-random.md): a reef, a coral garden, a wreck and a meadow,
// each a group of pieces that belong together. A scene is measured first, then placed where the composer spreads it
// (compose.ts); placing it lays its still pieces on the ground and lists its living things. Pure: no page.
import { clamp } from '../sim.ts';
import { between, drawOne, seeded, shuffled } from '../chance.ts';
import type { Random } from '../chance.ts';
import type { Budget, Range } from './budget.ts';
import type { Creature, Seabed } from './compose.ts';
import { tinted, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import type { Ground } from './ground.ts';
import { GLYPHS, glyph } from '../glyphs.ts';
import { anemoneShape, bush, eyes, fan, flowers, grass, rock, starfish, tubes, turns } from './pieces.ts';
import type { Flowers } from './pieces.ts';
import { ANCHOR, CLAM, ROAM, SCALLOP, SEAHORSE, SNAIL, URCHIN, bottle, cellsOf, dress } from './pixels.ts';
import type { Figure } from './pixels.ts';

/** What a scene lays its pieces with: the ground, the floor's random and the hues' own, the budget, the floor's lists
 * of living things, and whether a column is in sight (a phone's floor is cut at its edges). */
export interface Lay {
    ground: Ground;
    random: Random;
    paint: Random;
    budget: Budget;
    seabed: Seabed;
    /** Whether a column, and one either side, lie in the tank, not on the floor past its sides. */
    seen(col: number): boolean;
}

/** Something laid on the floor, measured first: a scene, or a part of one, or a thing on the open sand. Its width, in
 * columns, and how it lays itself down from a column. */
export interface Part {
    width: number;
    put(col: number): void;
}

/** The corals a garden draws from, each at most once; a new one joins the list here. */
const CORALS = [bush, fan, tubes] as const;
/** How far a coral's polyps stray from its hue, in degrees either side. */
const POLYP_SPREAD = 25;

/** A number drawn within a range. */
function within(random: Random, { least, most }: Range): number {
    return between(random, least, most);
}

/** How far a bed of sea flowers strays from its hue, in degrees either side. */
const FLOWER_SPREAD = 40;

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
            Array.from({ length: tall }, () => [{ ch: '│', cls: 'worm' }]),
            x,
            foot,
            true
        );
        lay.seabed.plumes.push({
            ...alive(lay, x, foot + tall),
            ch: glyph(random, GLYPHS.plume),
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

/** Sea flowers at the sand line under them, open and shut in the same hues: a living thing. */
function bloom(lay: Lay, col: number, { open, shut }: Flowers): void {
    const shade = hue(lay);
    const seed = Math.floor(lay.paint() * 2 ** 31);
    lay.ground.settle(col, widthOf(open));
    lay.seabed.blooms.push({
        ...alive(lay, col, lay.ground.surface(col)),
        open: tinted(open, shade, seeded(seed), FLOWER_SPREAD),
        shut: tinted(shut, shade, seeded(seed), FLOWER_SPREAD)
    });
}

/** A scene of parts side by side, `gap` columns apart and `margin` columns in from its sides, all on one patch of
 * level sand: its width is theirs, so what it lays down stays within it. */
function sideBySide(lay: Lay, parts: readonly Part[], gap: number, margin: number): Part {
    const width = parts.reduce((sum, part) => sum + part.width + gap, -gap) + 2 * margin;
    return {
        width,
        put(col) {
            lay.ground.settle(col + 1, width - 2);
            let at = col + margin;
            for (const part of parts) {
                part.put(at);
                at += part.width + gap;
            }
        }
    };
}

/** A bed at a scene's edge or in a meadow: a tuft of grass, or sea flowers. */
function bed(lay: Lay, piece: Sprite | Flowers): Part {
    if ('open' in piece) return { width: widthOf(piece.open), put: (col) => bloom(lay, col, piece) };
    return { width: widthOf(piece), put: (col) => tuft(lay, col, piece) };
}

/** Something stamped on the sand, levelled under it: a starfish, a few flowers. */
function stamped(lay: Lay, sprite: Sprite): Part {
    const width = widthOf(sprite);
    return {
        width,
        put(col) {
            lay.ground.settle(col, width);
            lay.ground.stamp(sprite, col, lay.ground.surface(col));
        }
    };
}

/** A starfish, in a hue of its own. */
export function star(lay: Lay): Part {
    return stamped(lay, tinted(starfish(lay.random), hue(lay), lay.paint));
}

/** A few sea flowers stamped on the sand, open, in hues of their own. */
export function posy(lay: Lay): Part {
    return stamped(lay, tinted(flowers(lay.random, lay.random() * 0.5).open, hue(lay), lay.paint, FLOWER_SPREAD));
}

/** A pixel thing that stands still, on sand levelled under it. */
export function prop(lay: Lay, figure: Figure): Part {
    const { cols } = cellsOf(figure, lay.seabed.column);
    return {
        width: cols,
        put(col) {
            lay.ground.settle(col, cols);
            lay.seabed.props.push({ col, row: lay.ground.surface(col), look: dress(figure, lay.paint) });
        }
    };
}

/** A pixel creature on sand levelled under it, with room to roam `roam` columns either way: a living thing. */
export function creature(lay: Lay, figure: Figure, list: Creature[], roam = 0): Part {
    const width = cellsOf(figure, lay.seabed.column).cols + 2 * roam;
    return {
        width,
        put(col) {
            lay.ground.settle(col, width);
            list.push({ ...alive(lay, col + roam, lay.ground.surface(col)), look: dress(figure, lay.paint) });
        }
    };
}

/** An anemone's foot, in columns either side of its core, and how far its tentacles reach either side. */
export const ANEMONE = { foot: 1, reach: 4 } as const;

/** An anemone on the sand at this column, in hues of its own: bubbles rise from it (src/tank/tank.ts). */
function anemone(lay: Lay, col: number): void {
    lay.ground.settle(col - ANEMONE.foot, 2 * ANEMONE.foot + 1);
    lay.seabed.anemones.push({
        ...alive(lay, col, lay.ground.surface(col)),
        hue: hue(lay),
        tip: hue(lay),
        shape: anemoneShape(lay.random)
    });
}

/** An anemone on open sand, room for its tentacles either side: a floor without a reef takes one, for the bubbles. */
export function anemoneBed(lay: Lay): Part {
    return { width: 2 * ANEMONE.reach + 1, put: (col) => anemone(lay, col + ANEMONE.reach) };
}

/** A reef: a rock, now and then a smaller one against it, kelp behind it, worms or a small coral on its top, an
 * anemone at one foot and grass at the other, a snail beyond it now and then; maybe a cave with eyes in it, a
 * seahorse in the kelp. Each of its parts is drawn before it is measured, so it takes the width it says. */
export function reef(lay: Lay): Part {
    const { ground, random, budget, seabed } = lay;
    const main = rock(random, within(random, budget.rock), random() < budget.chance.cave);
    const rockWidth = widthOf(main.sprite);
    const side = random() < budget.chance.sideRock ? rock(random, between(random, 0, 0.25), false) : undefined;
    const sideLeft = random() < 0.5;
    // The side rock leans three columns into the main one
    const sideWidth = side ? widthOf(side.sprite) - 3 : 0;
    const rocks = rockWidth + sideWidth;
    const tufts = grass(random, random());
    const snail = random() < budget.chance.snail ? creature(lay, SNAIL, seabed.snails, ROAM) : undefined;
    const drawnLeft = random() < 0.5;
    // The anemone's side, and the other: grass against the rock, the snail beyond it
    const grassRoom = widthOf(tufts) + 2 + (snail?.width ?? 0);
    return {
        width: budget.reefMargin + rocks + grassRoom,
        put(col) {
            // The anemone on its drawn side, or on the other if only that one is in sight: the bubbles rise from it
            const spots = { left: col + 2, right: col + grassRoom + rocks + 2 };
            const [drawn, other] = drawnLeft ? [spots.left, spots.right] : [spots.right, spots.left];
            const anemoneLeft = lay.seen(drawn) || !lay.seen(other) ? drawnLeft : !drawnLeft;
            const before = anemoneLeft ? budget.reefMargin : grassRoom;
            // The rocks on one patch of level sand, the main one's foot on it
            const start = col + before;
            const end = start + rocks;
            ground.settle(start, rocks);
            const left = start + (side && sideLeft ? sideWidth : 0);
            const foot = ground.surface(left);
            for (let i = 0, n = Math.round(within(random, budget.kelp)); i < n; i++)
                seabed.kelp.push({
                    ...alive(lay, left + Math.round(between(random, 3, rockWidth - 3)), foot + 1),
                    height: Math.round(within(random, budget.kelp.height)),
                    far: random() < 0.4,
                    turns: turns(random)
                });
            ground.stamp(main.sprite, left, foot);
            seabed.rocks.push({ col: left, row: foot, profile: main.profile });
            if (main.cave && random() < budget.chance.eyes)
                seabed.eyes.push({
                    ...alive(lay, left + main.cave.col + Math.floor((main.cave.width - 2) / 2), foot + 1),
                    ...eyes(random)
                });
            if (side) {
                const at = sideLeft ? start : left + rockWidth - 3;
                ground.stamp(side.sprite, at, foot);
                seabed.rocks.push({ col: at, row: foot, profile: side.profile });
            }
            // On its top, round its peak: worms, as many as it holds, or a coral on a narrow foot
            const peak = left + main.profile.indexOf(Math.max(...main.profile));
            if (random() < budget.chance.worms) {
                const count = Math.min(2 + Math.round(random() * 2), Math.floor((rockWidth - 3) / 2) + 1);
                const from = peak - count + Math.round(between(random, -2, 2));
                worms(lay, clamp(from, left + 1, left + rockWidth - 2 - 2 * (count - 1)), count);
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
            snail?.put(anemoneLeft ? grassAt + widthOf(tufts) + 1 : col + 1);
            // In the last stalk, clear of the rock and what stands on it, under the stalk's top
            const stalk = seabed.kelp.at(-1);
            if (stalk && random() < budget.chance.seahorse) {
                const horse = cellsOf(SEAHORSE, seabed.column);
                const row = Math.max(
                    stalk.row + 3 + Math.floor(random() * 4),
                    ground.highest(stalk.col + 1, horse.cols) + 1
                );
                if (row + horse.rows <= stalk.row + stalk.height)
                    seabed.seahorses.push({ ...alive(lay, stalk.col + 1, row), look: dress(SEAHORSE, lay.paint) });
            }
        }
    };
}

/** A coral garden: a few corals of different kinds side by side, the tallest in the middle, grass at its edges. */
export function garden(lay: Lay): Part {
    const { random, budget } = lay;
    const count = Math.round(within(random, budget.garden));
    const corals = shuffled(CORALS, random)
        .slice(0, count)
        .map((make) => coral(lay, make, within(random, budget.garden.size)))
        .toSorted((a, b) => a.length - b.length);
    // Tallest in the middle: the others alternately to its left and right
    const ordered: Sprite[] = [];
    corals.forEach((sprite, i) => (i % 2 ? ordered.unshift(sprite) : ordered.push(sprite)));
    // Grass at its left edge now and then; at its right, sea flowers or grass now and then
    const left = random() < budget.chance.grass ? grass(random, random() * 0.6) : undefined;
    const right =
        random() < budget.chance.flowers
            ? flowers(random, random() * 0.6)
            : random() < budget.chance.grass
              ? grass(random, 0)
              : undefined;
    const corner = (piece: Sprite | Flowers | undefined) => (piece ? [bed(lay, piece)] : []);
    const middle: Part[] = ordered.map((sprite) => ({
        width: widthOf(sprite),
        put: (col) => lay.seabed.corals.push({ ...alive(lay, col, lay.ground.surface(col)), sprite })
    }));
    return sideBySide(lay, [...corner(left), ...middle, ...corner(right)], 1, 1);
}

/** A wreck: a bottle or an anchor; a clam or a scallop beside it, a starfish, an urchin now and
 * then. */
export function wreck(lay: Lay): Part {
    const { random, budget, seabed } = lay;
    const thing = random() < budget.chance.bottle ? bottle(random) : ANCHOR;
    const shell = random() < budget.chance.clam ? CLAM : random() < budget.chance.scallop ? SCALLOP : undefined;
    const starred = random() < budget.chance.starfish;
    const spiny = random() < budget.chance.urchin;
    const parts: (Part | undefined)[] = [
        starred ? star(lay) : undefined,
        prop(lay, thing),
        shell === CLAM ? creature(lay, CLAM, seabed.clams) : shell && prop(lay, shell),
        spiny ? prop(lay, URCHIN) : undefined
    ];
    // Laid either way
    const laid = parts.filter((part) => part !== undefined);
    return sideBySide(lay, random() < 0.5 ? laid : laid.toReversed(), 2, 2);
}

/** A meadow: beds of sea flowers between tufts of grass, an urchin among them now and then. */
export function meadow(lay: Lay): Part {
    const { random, budget } = lay;
    // Flowers first, or grass
    const start = Math.floor(random() * 2);
    const [first, ...others] = Array.from({ length: 2 + Math.floor(random() * 2) }, (_, i) =>
        bed(lay, i % 2 === start ? flowers(random, random() * 0.8) : grass(random, random() * 0.5))
    );
    const spiny = random() < budget.chance.urchin;
    return sideBySide(lay, [first!, ...(spiny ? [prop(lay, URCHIN)] : []), ...others], 1, 1);
}
