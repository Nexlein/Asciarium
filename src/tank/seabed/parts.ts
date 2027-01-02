// What the seabed's scenes are made of, and what lies on the open sand between them
// (docs/adr/0028-the-seabed-is-drawn-at-random.md): corals, sea flowers, grass, anemones, creatures and things, each a
// part that is measured first, then laid on the ground where its scene or the composer puts it. A piece draws its
// style, characters, pixels or low poly, from the visit's mix, among those it may take
// (docs/adr/0032-ascii-and-pixel-art-mixed.md, docs/adr/0076-low-poly-on-the-seabed.md,
// docs/adr/0085-the-whole-seabed-in-three-styles.md). Pure: no page.
import { drawOne, drawSeed, drawUpTo, seeded, within } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Budget } from './budget.ts';
import type { Creature, Seabed } from './types.ts';
import { hasClass, tinted, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import type { Ground } from './ground.ts';
import { GLYPHS } from '../world/glyphs.ts';
import { MIXED_STYLES, MOTIF_STYLES, pixelParts } from '../world/mix.ts';
import type { Style, Styler } from '../world/mix.ts';
import * as models from './low-poly/garden.ts';
import * as landscape from './low-poly/landscape.ts';
import type { Model } from './low-poly/model.ts';
import * as pixelGarden from './relief/garden.ts';
import * as pixelLandscape from './relief/landscape.ts';
import * as motifs from './motifs.ts';
import { anemoneShape, bush, fan, flowers, grass, starfish, trinket, tubeShape, tubes } from './pieces.ts';
import type { Flowers } from './pieces.ts';
import { ROAM, cellsOf, dress, sizeOf } from './looks.ts';
import type { Thing } from './looks.ts';
import { drawThing } from './things.ts';
import type { Kind } from './things.ts';
import { starFigure, starShape, tubeFigure } from './figures/garden.ts';
import { anemoneDrawing, countOf, mixedWith, withMotifs } from './twins.ts';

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
export const DRAWN = { pixel: pixelLandscape, facets: landscape } as const;

/** Something laid on the floor, measured first: a scene, or a part of one, or a thing on the open sand. Its width, in
 * columns, and how it lays itself down from a column. */
export interface Part {
    width: number;
    put(col: number): void;
}

/** A kind of coral: its characters, its model in low poly, its drawing in pixels, and whether some of its polyps may
 * come in pixels among its characters. */
export interface Coral {
    make: (random: Random, size: number) => Sprite;
    model: (random: Random, size: number) => Model;
    pixels: (random: Random, size: number, hue: number) => Thing;
    mixes?: boolean;
}

export const BUSH: Coral = {
    make: bush,
    model: models.coral,
    pixels: (random, size, shade) => ({ ...pixelGarden.coral(random, size), hue: shade }),
    mixes: true
};
export const FAN: Coral = {
    make: fan,
    model: models.seaFan,
    pixels: (random, size, shade) => ({ ...pixelGarden.seaFan(random, size), hue: shade })
};
export const TUBES: Coral = {
    make: tubes,
    model: models.tubes,
    pixels: (random, size, shade) => tubeFigure(tubeShape(random, size), shade)
};
/** How far a coral's polyps stray from its hue, in degrees either side. */
const POLYP_SPREAD = 25;
/** How far a bed of sea flowers strays from its hue, in degrees either side. */
const FLOWER_SPREAD = 40;

/** A hue, drawn from the hues' own sequence. */
export function hue({ paint }: Lay): number {
    return drawUpTo(paint, 359);
}

/** A living thing standing here, still until the composer lets it move. */
export function alive(lay: Lay, col: number, row: number) {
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

/** Where a drawing stands for its middle to be over this column's, as the page draws it. */
export const centred = (thing: Thing, col: number, { cell }: Seabed) => col + (1 - sizeOf(thing).wide / cell) / 2;

/** A coral in a hue of its own: in characters, one that mixes now and then with some of its polyps in pixels, a round
 * head's or a star's, as its characters are; in pixels; or in low poly. */
export function coral(lay: Lay, { make, model, pixels, mixes }: Coral, size: number): Sprite | Thing {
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
export function tuft(lay: Lay, size: number): Part {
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

/** A bed of sea flowers at a scene's edge or in a meadow. */
export function flowerBed(lay: Lay, size: number): Part {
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
export function prop(lay: Lay, thing: Thing): Part {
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
export function anemone(lay: Lay, col: number): void {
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
