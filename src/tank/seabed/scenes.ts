// The seabed's scenes (docs/adr/0028-the-seabed-is-drawn-at-random.md): a reef, a coral garden, a wreck and a meadow,
// each a group of pieces that belong together. A scene is measured first, then placed where the composer spreads it
// (compose.ts); placing it lays its still pieces on the ground and lists its living things. A piece draws its style,
// characters, pixels or low poly, from the visit's mix, among those it may take
// (docs/adr/0032-ascii-and-pixel-art-mixed.md, docs/adr/0076-low-poly-on-the-seabed.md,
// docs/adr/0085-the-whole-seabed-in-three-styles.md). Pure: no page.
import { clamp } from '../world/sim.ts';
import { drawCount, drawOne, drawSeed, drawUpTo, seeded, shuffled, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Budget } from './budget.ts';
import type { Creature, Seabed } from './types.ts';
import { GRID, hasClass, space, tinted, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import type { Ground } from './ground.ts';
import { GLYPHS, glyph } from '../world/glyphs.ts';
import { MIXED_STYLES, MOTIF_STYLES, partsOf, pixelParts } from '../world/mix.ts';
import type { Style, Styler } from '../world/mix.ts';
import * as models from './low-poly/garden.ts';
import * as landscape from './low-poly/landscape.ts';
import type { Model } from './low-poly/model.ts';
import * as facetMotifs from './low-poly/motifs.ts';
import { tintsOf } from './tints.ts';
import * as pixelGarden from './relief/garden.ts';
import * as pixelLandscape from './relief/landscape.ts';
import * as motifs from './motifs.ts';
import {
    anemoneShape,
    bush,
    eyes,
    fan,
    flowers,
    grass,
    rock,
    starfish,
    trinket,
    tubeShape,
    tubes,
    turns
} from './pieces.ts';
import type { Flowers, Rock } from './pieces.ts';
import { ROAM, cellsOf, dress, sizeOf } from './looks.ts';
import type { Paints, Thing } from './looks.ts';
import { drawThing } from './things.ts';
import type { Kind } from './things.ts';
import { anemoneDrawing, countOf, mixedWith, starFigure, starShape, tubeFigure, withMotifs } from './twins.ts';

/** What a scene lays its pieces with: the ground, the floor's random, the hues' own and the twins' own, the budget,
 * the floor's lists of living things, whether a column is in sight (a phone's floor is cut at its edges), and a piece's
 * style, among those it may take. */
export interface Lay {
    ground: Ground;
    random: Random;
    paint: Random;
    /** What the twins draw their motifs, figures and mixed parts from, apart from the shapes and hues. */
    twin: Random;
    style: Styler['style'];
    budget: Budget;
    seabed: Seabed;
    /** Whether a column, and one either side, lie in the tank, not on the floor past its sides. */
    seen(col: number): boolean;
}

/** What draws the grass and the kelp, by their style. */
const DRAWN = { pixel: pixelLandscape, facets: landscape } as const;

/** Something laid on the floor, measured first: a scene, or a part of one, or a thing on the open sand. Its width, in
 * columns, and how it lays itself down from a column. */
export interface Part {
    width: number;
    put(col: number): void;
}

/** A kind of coral: its characters, its model in low poly, its drawing in pixels, and whether some of its polyps may
 * come in pixels among its characters. */
interface Coral {
    make: (random: Random, size: number) => Sprite;
    model: (random: Random, size: number) => Model;
    pixels: (random: Random, size: number, hue: number) => Thing;
    mixes?: boolean;
}

const BUSH: Coral = {
    make: bush,
    model: models.coral,
    pixels: (random, size, shade) => ({ ...pixelGarden.coral(random, size), hue: shade }),
    mixes: true
};
const FAN: Coral = {
    make: fan,
    model: models.seaFan,
    pixels: (random, size, shade) => ({ ...pixelGarden.seaFan(random, size), hue: shade })
};
const TUBES: Coral = {
    make: tubes,
    model: models.tubes,
    pixels: (random, size, shade) => tubeFigure(tubeShape(random, size), shade)
};

/** The corals a garden draws from, each at most once; a new one joins the list here. */
const CORALS = [BUSH, FAN, TUBES] as const;
/** How far a coral's polyps stray from its hue, in degrees either side. */
const POLYP_SPREAD = 25;

/** How far a bed of sea flowers strays from its hue, in degrees either side. */
const FLOWER_SPREAD = 40;
/** A worm's tube, in rows; how far worms stray from the rock's peak, in columns either way; how far apart their plumes
 * lie in hue, one to the next, in degrees. */
const WORM = { tube: [1, 2], stray: [-2, 2], hues: [12, 28] } as const;
/** The size of a coral on a rock, a small one. */
const PERCHED = [0, 0.3] as const;
/** How far in from a rock's sides a stalk of kelp behind it stands, in columns. */
const KELP_IN = 3;
/** How many columns a reef's side rock leans into its main one. */
const SIDE_ROCK_IN = 3;
/** How high a seahorse holds on in its stalk, in rows over the stalk's foot, under its top. */
const HOLD = [3, 6] as const;

/** A hue, drawn from the hues' own sequence. */
function hue({ paint }: Lay): number {
    return drawUpTo(paint, 359);
}

/** A living thing standing here, still until the composer lets it move. */
function alive(lay: Lay, col: number, row: number) {
    return { col, row, moves: false, tempo: lay.random() };
}

/** A sequence of a thing's own, from one draw of the floor's: what comes after it is the same however it is drawn. */
function own({ random }: Lay): Random {
    return seeded(drawSeed(random));
}

/** A thing of this kind, in pixels or in low poly. */
export function made(lay: Lay, kind: Kind, style: 'pixel' | 'facets' = lay.style(['pixel', 'facets'])) {
    return drawThing(kind, style, own(lay));
}

/** Worms on whatever is under them, two columns apart: in low poly, or a tube each in characters under a plume, a
 * living thing of its own, in characters, in pixels, or some of each. */
function worms(lay: Lay, col: number, count: number): void {
    const { ground, random, seabed } = lay;
    const shade = hue(lay);
    const apart = drawCount(lay.paint, WORM.hues);
    const style = lay.style(MIXED_STYLES);
    const parts = partsOf(style, lay.twin, count);
    const plume = parts.includes(true) ? motifs.plume(lay.twin) : undefined;
    // Before any stands: one in low poly may reach over the next one's column
    const feet = Array.from({ length: count }, (_, i) => ground.highest(col + 2 * i, 1));
    for (const [i, foot] of feet.entries()) {
        const x = col + 2 * i;
        const tall = drawCount(random, WORM.tube);
        const tone = (shade + (i - 1) * apart + 360) % 360;
        const ch = glyph(random, GLYPHS.plume);
        if (style === 'facets') wormOn(lay, x, foot, { ...models.worm(lay.twin, tall), hue: tone });
        else {
            ground.stamp(
                Array.from({ length: tall }, () => [{ ch: '│', cls: 'worm' }]),
                x,
                foot,
                true
            );
            seabed.plumes.push({
                ...alive(lay, x, foot + tall),
                ch,
                hue: tone,
                ...(parts[i] && plume ? { motifs: plume } : {})
            });
        }
    }
}

/** Where a drawing stands for its middle to be over this column's, as the page draws it. */
const centred = (thing: Thing, col: number, { cell }: Seabed) => col + (1 - sizeOf(thing).wide / cell) / 2;

/** A worm in low poly, tube and plume, its middle over this column's. */
function wormOn(lay: Lay, col: number, foot: number, worm: Model): void {
    const { ground, seabed } = lay;
    const wide = sizeOf(worm).wide / seabed.cell;
    const at = centred(worm, col, seabed);
    // Its plume reaches over the columns beside it
    const first = Math.floor(at);
    ground.cover(first, Math.ceil(at + wide) - first, foot + cellsOf(worm, seabed.column).rows);
    seabed.plumes.push({ ...alive(lay, at, foot), look: dress(worm, lay.paint) });
}

/** A coral in a hue of its own: in characters, one that mixes now and then with some of its polyps in pixels, a round
 * head's or a star's, as its characters are; in pixels; or in low poly. */
function coral(lay: Lay, { make, model, pixels, mixes }: Coral, size: number): Sprite | Thing {
    const random = own(lay);
    const shade = hue(lay);
    const style = lay.style<Style>(mixes ? MIXED_STYLES : MOTIF_STYLES);
    if (style === 'facets') return { ...model(random, size), hue: shade };
    if (style === 'pixel') return pixels(random, size, shade);
    const sprite = tinted(make(random, size), shade, lay.paint, POLYP_SPREAD);
    if (style !== 'mixed') return sprite;
    const tip = sprite.flat().find((cell) => hasClass(cell, 'polyp'))!.ch;
    return mixedWith(
        sprite,
        'polyp',
        GLYPHS.star.includes(tip) ? motifs.star(lay.twin) : motifs.bead(lay.twin),
        lay.twin
    );
}

/** Sea flowers: in characters, now and then some of them in pixels, open and shut alike; in pixels; or in low poly. */
function seaFlowers(lay: Lay, size: number): Flowers | Thing {
    const random = own(lay);
    const style = lay.style(MIXED_STYLES);
    if (style === 'facets') return models.seaFlowers(random, size);
    if (style === 'pixel') return pixelGarden.seaFlowers(random, size);
    const { open, shut } = flowers(random, size);
    if (style === 'ascii') return { open, shut };
    const parts = pixelParts(lay.twin, countOf(open, 'bloom'));
    return {
        open: withMotifs(open, 'bloom', motifs.flower(lay.twin), parts),
        shut: withMotifs(shut, 'bloom', motifs.bud(lay.twin), parts)
    };
}

/** A tuft of grass on sand levelled under it, a living thing: it may sway. In characters, in pixels or in low
 * poly. */
function tuft(lay: Lay, size: number): Part {
    const random = own(lay);
    const { ground, seabed } = lay;
    const style = lay.style(MOTIF_STYLES);
    if (style !== 'ascii') return creature(lay, DRAWN[style].grass(random, size), seabed.grass);
    const sprite = grass(random, size);
    const width = widthOf(sprite);
    return {
        width,
        put(col) {
            ground.settle(col, width);
            seabed.grass.push({ ...alive(lay, col, ground.surface(col)), sprite });
        }
    };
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

/** A bed of sea flowers at a scene's edge or in a meadow. */
function flowerBed(lay: Lay, size: number): Part {
    const piece = seaFlowers(lay, size);
    if ('open' in piece) return { width: widthOf(piece.open), put: (col) => bloom(lay, col, piece) };
    return creature(lay, piece, lay.seabed.blooms);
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

/** A starfish, in a hue of its own: a character, or its arms in pixels or in low poly. */
export function star(lay: Lay): Part {
    const shade = hue(lay);
    const style = lay.style(MOTIF_STYLES);
    if (style === 'pixel') return prop(lay, starFigure(starShape(lay.twin), shade));
    if (style === 'facets') return prop(lay, { ...models.starfish(lay.twin), hue: shade });
    return stamped(lay, tinted(starfish(lay.random), shade, lay.paint));
}

/** A few sea flowers that stand still on the sand, open, in hues of their own. */
export function posy(lay: Lay): Part {
    const piece = seaFlowers(lay, within(lay.random, lay.budget.trinkets.posySize));
    if (!('open' in piece)) return prop(lay, piece);
    return stamped(lay, tinted(piece.open, hue(lay), lay.paint, FLOWER_SPREAD));
}

/** A shell or pebbles on the sand: in characters, in pixels or in low poly. */
export function trinketPart(lay: Lay): Part {
    const { random } = lay;
    const style = lay.style(MOTIF_STYLES);
    const shell = random() < lay.budget.chance.shell;
    if (style === 'ascii') return stamped(lay, trinket(random, shell));
    return prop(lay, made(lay, shell ? drawOne(random, ['cockle', 'spiral'] as const) : 'pebbles', style));
}

/** A drawn thing that stands still, on sand levelled under it. */
function prop(lay: Lay, thing: Thing): Part {
    const { cols } = cellsOf(thing, lay.seabed.column);
    return {
        width: cols,
        put(col) {
            lay.ground.settle(col, cols);
            lay.seabed.props.push({ col, row: lay.ground.surface(col), look: dress(thing, lay.paint) });
        }
    };
}

/** A creature drawn on sand levelled under it, with room to roam `roam` columns either way: a living thing. */
export function creature(lay: Lay, thing: Thing, list: { push: (creature: Creature) => unknown }, roam = 0): Part {
    const width = cellsOf(thing, lay.seabed.column).cols + 2 * roam;
    return {
        width,
        put(col) {
            lay.ground.settle(col, width);
            list.push({ ...alive(lay, col + roam, lay.ground.surface(col)), look: dress(thing, lay.paint) });
        }
    };
}

/** A shrimp on the open sand: one that walks, with room to scuttle either way, a living thing; one curled up, still
 * where it rests. */
export function shrimpPart(lay: Lay): Part {
    const thing = made(lay, 'shrimp');
    return thing.poses.length > 1 ? creature(lay, thing, lay.seabed.shrimps, ROAM) : prop(lay, thing);
}

/** An anemone's foot, in columns either side of its core, and the room its tentacles have either side: the longest
 * reach a little further, over what stands beside it. */
export const ANEMONE = { foot: 1, reach: 4 } as const;

/** An anemone on the sand at this column, in hues of its own: bubbles rise from it (src/tank/screen/measure.ts). In
 * characters, in pixels, in low poly, or its tentacles in characters with some of their beads in pixels. */
function anemone(lay: Lay, col: number): void {
    lay.ground.settle(col - ANEMONE.foot, 2 * ANEMONE.foot + 1);
    const shape = anemoneShape(lay.random);
    const [shade, tip] = [hue(lay), hue(lay)];
    const style = lay.style(MIXED_STYLES);
    lay.seabed.anemones.push({
        ...alive(lay, col, lay.ground.surface(col)),
        hue: shade,
        tip,
        shape,
        drawing: anemoneDrawing(style, shape, shade, lay.twin)
    });
}

/** An anemone on open sand, room for its tentacles either side: one on a floor without a reef, for the bubbles, and
 * more now and then. */
export function anemoneBed(lay: Lay): Part {
    return { width: 2 * ANEMONE.reach + 1, put: (col) => anemone(lay, col + ANEMONE.reach) };
}

/** A small coral on a rock, its foot at this column, the rock's peak: what is drawn stands a little in the rock, so its
 * foot shows no water under it. */
function perch({ ground, seabed, paint }: Lay, piece: Sprite | Thing, peak: number): void {
    if (Array.isArray(piece)) {
        const width = widthOf(piece);
        const at = peak - Math.floor(width / 2);
        ground.stamp(piece, at, ground.highest(at + 1, width - 2), true);
        return;
    }
    const { cols, rows } = cellsOf(piece, seabed.column);
    const col = Math.round(centred(piece, peak, seabed));
    const row = Math.min(...[-1, 0, 1].map((beside) => ground.highest(peak + beside, 1)));
    ground.cover(col, cols, row + rows);
    seabed.props.push({ col, row, look: dress(piece, paint) });
}

/** How a reef's rocks are drawn, all of them alike: their style, and their colours unless they are in characters. */
type Stone = { style: 'ascii' } | { style: 'pixel' | 'facets'; paints: Paints };

/** A reef's stone, in the visit's mix. */
function stoneOf(lay: Lay): Stone {
    const style = lay.style(MOTIF_STYLES);
    return style === 'ascii' ? { style } : { style, paints: tintsOf(lay.paint) };
}

/** A rock in characters over a solid mass; or drawn whole, in pixels or in low poly: on the grid it takes the room of
 * what is drawn, blank. */
function boulder(
    lay: Lay,
    stone: Stone,
    size: number,
    cave: boolean,
    tall?: number
): Rock & Pick<Seabed['rocks'][number], 'cut'> {
    const drawn = rock(lay.random, size, cave, tall);
    if (stone.style === 'ascii') return drawn;
    const { style, paints } = stone;
    const { profile, ...shape } =
        style === 'pixel'
            ? pixelLandscape.carveRock(lay.twin, drawn, lay.seabed.cell)
            : landscape.cutRock(lay.twin, drawn, lay.seabed.column);
    const rows = Math.floor(Math.max(...profile)) + 1;
    const sprite = Array.from({ length: rows }, (_, row) =>
        profile.map((height) => (rows - 1 - row <= height ? { ch: ' ', cls: 'rock-cut' } : space()))
    );
    return { ...drawn, profile, sprite, cut: { ...shape, paints } };
}

/** Lays a rock down, its foot on this row. */
function layRock(
    { ground, seabed }: Lay,
    { sprite, profile, cut }: ReturnType<typeof boulder>,
    col: number,
    row: number
): void {
    ground.stamp(sprite, col, row);
    seabed.rocks.push({ col, row, profile, ...(cut ? { cut } : {}) });
}

/** A stalk of kelp behind a rock, `height` rows high over this column, a living thing: it may sway. In characters; or
 * in pixels or in low poly, its foot over the column's middle. */
function growKelp(lay: Lay, col: number, row: number, height: number): void {
    const { random, budget, seabed } = lay;
    const far = random() < budget.chance.farKelp;
    // Drawn in any style: what comes after is the same whichever it is
    const winds = turns(random);
    const style = lay.style(MOTIF_STYLES);
    if (style === 'ascii') {
        seabed.kelp.push({ ...alive(lay, col, row), height, far, turns: winds });
        return;
    }
    const drawn = DRAWN[style].kelp(lay.twin, height * GRID.line, far);
    seabed.kelp.push({ ...alive(lay, centred(drawn, col, seabed), row), look: dress(drawn, lay.paint) });
}

/** A reef: a rock, now and then a smaller one against it, kelp behind it, worms or a small coral on its top, an
 * anemone at one foot and grass at the other, a snail beyond it now and then; maybe a cave with eyes in it, a
 * seahorse in the kelp. Each of its parts is drawn before it is measured, so it takes the width it says. */
export function reef(lay: Lay): Part {
    const { ground, random, budget, seabed } = lay;
    // Its rocks in one style and one stone, as flat or as tall for their size
    const stone = stoneOf(lay);
    const size = within(random, budget.rock);
    const main = boulder(lay, stone, size, random() < budget.chance.cave);
    const rockWidth = widthOf(main.sprite);
    const side =
        random() < budget.chance.sideRock
            ? boulder(lay, stone, Math.min(size, within(random, budget.sideRockSize)), false, main.tall)
            : undefined;
    const sideLeft = random() < 0.5;
    // The side rock leans into the main one
    const sideWidth = side ? widthOf(side.sprite) - SIDE_ROCK_IN : 0;
    const rocks = rockWidth + sideWidth;
    const tufts = tuft(lay, within(random, budget.reefGrass));
    const crawler = random() < budget.chance.snail ? creature(lay, made(lay, 'snail'), seabed.snails, ROAM) : undefined;
    const drawnLeft = random() < 0.5;
    const margin = drawCount(random, budget.reefMargin);
    // The anemone's side, and the other: grass against the rock, the snail beyond it
    const grassRoom = tufts.width + 2 + (crawler?.width ?? 0);
    return {
        width: margin + rocks + grassRoom,
        put(col) {
            // The anemone on its drawn side, or on the other if only that one is in sight: the bubbles rise from it
            const spots = { left: col + 2, right: col + grassRoom + rocks + margin - 3 };
            const [drawn, other] = drawnLeft ? [spots.left, spots.right] : [spots.right, spots.left];
            const anemoneLeft = lay.seen(drawn) || !lay.seen(other) ? drawnLeft : !drawnLeft;
            const before = anemoneLeft ? margin : grassRoom;
            // The rocks on one patch of level sand, the main one's foot on it
            const start = col + before;
            const end = start + rocks;
            ground.settle(start, rocks);
            const left = start + (side && sideLeft ? sideWidth : 0);
            const foot = ground.surface(left);
            const stalks = Array.from({ length: drawCount(random, budget.kelp.count) }, () => ({
                col: left + drawCount(random, [KELP_IN, rockWidth - KELP_IN]),
                row: foot + 1,
                height: drawCount(random, budget.kelp.height)
            }));
            for (const { col: at, row, height } of stalks) growKelp(lay, at, row, height);
            layRock(lay, main, left, foot);
            if (main.cave && random() < budget.chance.eyes) {
                const drawnAs = lay.style(MOTIF_STYLES);
                const twins = { ascii: undefined, pixel: motifs.eyes, facets: facetMotifs.eyes }[drawnAs];
                seabed.eyes.push({
                    ...alive(lay, left + main.cave.col + Math.floor((main.cave.width - 2) / 2), foot + 1),
                    ...eyes(random),
                    ...(twins ? { motifs: twins(lay.twin) } : {})
                });
            }
            if (side) layRock(lay, side, sideLeft ? start : left + rockWidth - SIDE_ROCK_IN, foot);
            // On its top, round its peak: worms, as many as it holds, or a coral on a narrow foot
            const peak = left + main.profile.indexOf(Math.max(...main.profile));
            if (random() < budget.chance.worms) {
                const count = Math.min(drawCount(random, budget.wormCount), Math.floor((rockWidth - 3) / 2) + 1);
                const from = peak - count + drawCount(random, WORM.stray);
                worms(lay, clamp(from, left + 1, left + rockWidth - 2 - 2 * (count - 1)), count);
            } else {
                perch(lay, coral(lay, drawOne(random, [BUSH, FAN] as const), within(random, PERCHED)), peak);
            }
            // At its feet
            anemone(lay, anemoneLeft ? spots.left : spots.right);
            const grassAt = anemoneLeft ? end + 1 : start - 1 - tufts.width;
            tufts.put(grassAt);
            crawler?.put(anemoneLeft ? grassAt + tufts.width + 1 : col + 1);
            // In the last stalk, clear of the rock and what stands on it, under the stalk's top
            const hold = stalks.at(-1);
            if (hold && random() < budget.chance.seahorse) {
                const thing = made(lay, 'seahorse');
                const horse = cellsOf(thing, seabed.column);
                const row = Math.max(hold.row + drawCount(random, HOLD), ground.highest(hold.col + 1, horse.cols) + 1);
                if (row + horse.rows <= hold.row + hold.height)
                    seabed.seahorses.push({ ...alive(lay, hold.col + 1, row), look: dress(thing, lay.paint) });
            }
        }
    };
}

/** A garden's coral, a living thing. */
function grown(lay: Lay, kind: Coral, size: number): Part {
    const { corals } = lay.seabed;
    const piece = coral(lay, kind, size);
    if (!Array.isArray(piece)) return creature(lay, piece, corals);
    const put = (col: number) => corals.push({ ...alive(lay, col, lay.ground.surface(col)), sprite: piece });
    return { width: widthOf(piece), put };
}

/** A coral garden: a few corals of different kinds side by side, in any order, grass or sea flowers at its edges. */
export function garden(lay: Lay): Part {
    const { random, budget } = lay;
    const count = drawCount(random, budget.garden.count);
    const corals = shuffled(CORALS, random)
        .slice(0, count)
        .map((kind) => grown(lay, kind, within(random, budget.garden.size)));
    // Grass at one edge now and then; at the other, sea flowers or grass now and then
    const left = random() < budget.chance.grass ? tuft(lay, within(random, budget.garden.edge)) : undefined;
    const right =
        random() < budget.chance.flowers
            ? flowerBed(lay, within(random, budget.garden.edge))
            : random() < budget.chance.grass
              ? tuft(lay, within(random, budget.garden.edge))
              : undefined;
    // Laid either way
    const laid = [left, ...corals, right].filter((part) => part !== undefined);
    return sideBySide(lay, random() < 0.5 ? laid : laid.toReversed(), 1, 1);
}

/** A wreck: a bottle or an anchor; a clam or a scallop beside it, a starfish, an urchin now and then, and rarely a
 * treasure chest, which opens now and then. */
export function wreck(lay: Lay): Part {
    const { random, budget, seabed } = lay;
    const thing = made(lay, random() < budget.chance.bottle ? 'bottle' : 'anchor');
    const shell = random() < budget.chance.clam ? 'clam' : random() < budget.chance.scallop ? 'scallop' : undefined;
    const starred = random() < budget.chance.starfish;
    const spiny = random() < budget.chance.urchin;
    const treasure = random() < budget.chance.chest;
    const parts: (Part | undefined)[] = [
        starred ? star(lay) : undefined,
        prop(lay, thing),
        treasure ? creature(lay, made(lay, 'chest'), seabed.chests) : undefined,
        shell === 'clam' ? creature(lay, made(lay, 'clam'), seabed.clams) : shell && prop(lay, made(lay, 'scallop')),
        spiny ? prop(lay, made(lay, 'urchin')) : undefined
    ];
    const laid = parts.filter((part) => part !== undefined);
    return sideBySide(lay, shuffled(laid, random), 2, 2);
}

/** A meadow: beds of sea flowers between tufts of grass, an urchin among them now and then. */
export function meadow(lay: Lay): Part {
    const { random, budget } = lay;
    // Flowers first, or grass
    const start = drawUpTo(random, 1);
    const { beds, flowers: bloomSize, grass: grassSize } = budget.meadow;
    const count = drawCount(random, beds);
    const bedAt = (i: number) =>
        i % 2 === start ? flowerBed(lay, within(random, bloomSize)) : tuft(lay, within(random, grassSize));
    const laid = Array.from({ length: count }, (_, i) => bedAt(i));
    if (random() < budget.chance.urchin) laid.splice(drawUpTo(random, count), 0, prop(lay, made(lay, 'urchin')));
    return sideBySide(lay, laid, 1, 1);
}
