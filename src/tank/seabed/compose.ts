// The seabed, drawn at random for each visit (docs/adr/0028-the-seabed-is-drawn-at-random.md): sand of a drawn kind,
// a few scenes spread along it with open sand between (reef.ts, scenes.ts), small things on the open sand, a
// crab that crosses now and then, the far dunes, and the sediment the footer lies in. Every count, size and chance
// comes from the screen's budget (budget.ts). The hues come from a sequence of their own, seeded from the floor's, so
// a change to the colours never moves a thing; the twins' motifs and figures from another
// (docs/adr/0032-ascii-and-pixel-art-mixed.md). Pure: no page; src/tank/seabed/draw.ts puts it in the page.
import { keysOf } from '../../../shared/json.ts';
import { OVERHANG } from '../screen/bounds.ts';
import type { Screen } from '../world/screen-kind.ts';
import { clamp } from '../world/geometry.ts';
import { drawNear, drawOne, drawUpTo, drawWeighted, seeded, shuffled, within } from '../world/chance.ts';
import type { Range } from '../world/chance.ts';
import { MOTIF_STYLES, styler } from '../world/mix.ts';
import type { Mix } from '../world/mix.ts';
import * as facetMotifs from './low-poly/motifs.ts';
import * as motifs from './motifs.ts';
import { BUDGET } from './budget.ts';
import type { Budget } from './budget.ts';
import { GRID, blank } from './grid.ts';
import type { Sprite } from './grid.ts';
import { createGround, farDunes } from './ground.ts';
import { ROAM, dress } from './looks.ts';
import { trinket } from './pieces.ts';
import { ANEMONE, anemoneBed, creature, made, posy, shrimpPart, star, trinketPart } from './parts.ts';
import type { Lay, Part } from './parts.ts';
import { reef } from './reef.ts';
import { garden, meadow, wreck } from './scenes.ts';
import type { Living, Seabed } from './types.ts';

/** The grid's rows: the highest a rock and what stands on it reach, over the highest dune. */
const ROWS = 24;
/** The footer's sediment in rows, and its grains: a dot at `dot` of the draws, else a colon at `colon`, else a tick. */
const SEDIMENT = { rows: 10, dot: 0.6, colon: 0.6 } as const;
/** How far the scenes keep from the floor's sides, less the budget's overhang, and from each other, in columns. */
const SIDE = 3;
const GAP = 2;
/** The share of the open sand each gap between the scenes and the sides takes, drawn for each, then scaled to fill. */
const SHARE: Range = [0.5, 1.5];

/** The small things on the open sand, by their share in the budget (`trinkets.shares`), in the order they are drawn. */
const SMALL = { star, posy, trinket: trinketPart } as const;

/** Sets the twins' sequence apart from the hues', seeded the same. */
const TWIN_SALT = 0x51ed_270b;

/** A part measured, and the room its styles spent, given back if it is never laid. */
type Measured = Part & { spent: number };

/** What the scenes and the open sand are laid with: how to lay anything, the tank's columns on the floor, and how to
 * measure a part and give back the room one never laid had spent. */
interface Floor {
    lay: Lay;
    tank: { from: number; to: number };
    measured: (make: () => Part) => Measured;
    refund: (spent: number) => void;
}

/** Lays the scenes: about one per so many columns, of kinds in a drawn order so a floor has a little of each, now and
 * then one twice; one that would not fit beside those before it gives way to the next. */
function layScenes({ lay, measured, refund }: Floor): void {
    const { random, budget, seabed } = lay;
    const { cols } = seabed;
    const { columnsEach, stray } = budget.scenes;
    const [least, greatest] = budget.scenes.count;
    // On the widest screens too, now and then fewer than the most
    const about = Math.min(cols / columnsEach, greatest - stray);
    const count = clamp(drawNear(random, [about - stray, about + stray]), least, greatest);
    const edge = SIDE - budget.overhang;
    const inside = cols - 2 * edge;
    const kept: Measured[] = [];
    let used = 0;
    let hasReef = false;
    const kinds = shuffled([reef, garden, wreck, meadow, drawOne(random, [garden, wreck, meadow] as const)], random);
    for (const make of kinds) {
        if (kept.length === count) break;
        const scene = measured(() => make(lay));
        // A reef as wide as a narrow phone's floor would have its anemone out of sight on both sides
        if (used + scene.width + GAP * kept.length > inside || (make === reef && scene.width > cols - 2 * SIDE - 2)) {
            refund(scene.spent);
            continue;
        }
        kept.push(scene);
        used += scene.width;
        hasReef ||= make === reef;
    }
    const scenes = shuffled(kept, random);
    // Without a reef, an anemone of its own beside any of the scenes, all of them in sight so it is: the widest scenes
    // give way to it if it does not fit
    // Measured as the scenes are, though it draws its style only once laid, and is never given back
    const bed = hasReef ? undefined : measured(() => anemoneBed(lay));
    if (bed) {
        while (scenes.length > 0 && used + bed.width + GAP * scenes.length > cols - 2 * SIDE) {
            const widest = scenes.reduce((most, scene) => (scene.width > most.width ? scene : most));
            scenes.splice(scenes.indexOf(widest), 1);
            used -= widest.width;
            refund(widest.spent);
        }
        scenes.splice(drawUpTo(random, scenes.length), 0, bed);
    }
    spread(scenes, cols, bed ? SIDE : edge, random).forEach((col, i) => {
        const scene = scenes[i]!;
        scene.put(col);
        // The anemone's bed is open sand, not a scene
        if (scene !== bed) seabed.scenes.push({ col, width: scene.width });
    });
}

/** Lays small things on the open sand, and what lives there: in sight, at least in part, so nothing is drawn, nor any
 * of the budget spent, where none can see it; clear of the scenes, of the anemones' tentacles and of what was laid on
 * it before. Each stands on sand levelled under it. */
function layOpenSand({ lay, tank, measured, refund }: Floor): void {
    const { ground, random, budget, seabed } = lay;
    const { cols } = seabed;
    const taken = [...seabed.scenes];
    const open = (col: number, width: number) =>
        col >= 1 &&
        col + width < cols &&
        col + width - 1 >= tank.from &&
        col <= tank.to &&
        taken.every((span) => col + width + 1 < span.col || col > span.col + span.width + 1) &&
        seabed.anemones.every((spot) => col + width - 1 < spot.col - ANEMONE.reach || col > spot.col + ANEMONE.reach);
    // Laid where it fits, a column drawn among those open, if any; else its styles' room given back
    const layOpen = (thing: Measured) => {
        const col = drawOne(
            random,
            Array.from({ length: cols }, (_, at) => at).filter((at) => open(at, thing.width))
        );
        if (col === undefined) return refund(thing.spent);
        ground.settle(col, thing.width);
        taken.push({ col, width: thing.width });
        thing.put(col);
    };
    // More anemones, now and then, than the one every floor has
    for (let i = 0, n = drawNear(random, per100(cols, budget.moreAnemones)); i < n; i++)
        layOpen(measured(() => anemoneBed(lay)));
    // Now and then a snail away from the reefs, a shrimp, walking or curled up still, and a hermit crab, each
    // somewhere it fits
    if (random() < budget.chance.snail) layOpen(measured(() => creature(lay, made(lay, 'snail'), seabed.snails, ROAM)));
    if (random() < budget.chance.shrimp) layOpen(measured(() => shrimpPart(lay)));
    if (random() < budget.chance.hermit) layOpen(measured(() => creature(lay, made(lay, 'hermit'), seabed.hermits)));
    // Small things: a starfish, a few flowers, pebbles or a shell, each by its share, in one draw
    const small = keysOf(SMALL).map((kind) => ({ weight: budget.trinkets.shares[kind], kind }));
    for (let i = 0, n = drawNear(random, per100(cols, budget.trinkets.per100)); i < n; i++) {
        const { kind } = drawWeighted(random, small);
        layOpen(measured(() => SMALL[kind](lay)));
    }
}

/** The floor of a tank `cols` characters wide, on this screen, drawn with `random`, its columns `cell` pixels wide;
 * `mix` says how readily each thing comes in each of its styles. */
export function composeSeabed(cols: number, screen: Screen, random: () => number, cell: number, mix: Mix): Seabed {
    const budget = BUDGET[screen];
    // Drawn first, so the shapes after it are the same whatever the hues draw
    const seed = Math.floor(random() * 2 ** 31);
    const paint = seeded(seed);
    // Each piece's style, from the twins' sequence: in characters, if it has any, once the floor holds the most it may
    // otherwise
    const twin = seeded(seed ^ TWIN_SALT);
    const styles = styler(mix, twin, budget.drawn);
    const { style } = styles;
    const ground = createGround(cols, ROWS, random, budget.grains.sand);
    const seabed: Seabed = {
        cols,
        column: Math.min(cell, GRID.narrowest),
        cell,
        grid: ground.grid,
        level: ground.level,
        back: farDunes(cols, random),
        scenes: [],
        rocks: [],
        kelp: [],
        anemones: [],
        grass: [],
        plumes: [],
        clams: [],
        props: [],
        shrimps: [],
        eyes: [],
        snails: [],
        hermits: [],
        blooms: [],
        corals: [],
        seahorses: [],
        chests: [],
        sediment: []
    };
    // The tank's columns on the floor, which overhangs it by OVERHANG on the left and up to a column more on the right;
    // a column in sight with one either side: an anemone's tentacles
    const tank = { from: OVERHANG / cell, to: cols - OVERHANG / cell - 1 };
    const seen = (col: number) => col - 1 >= tank.from && col + 2 <= tank.to;
    const lay: Lay = { ground, random, paint, twin, style, budget, seabed, seen };
    const floor: Floor = {
        lay,
        tank,
        measured: (make) => {
            const before = styles.spent();
            const part = make();
            return { ...part, spent: styles.spent() - before };
        },
        refund: styles.refund
    };

    layScenes(floor);
    layOpenSand(floor);
    seabed.sediment = sediment(cols, lay);
    chooseMoving(seabed, budget, seen, random);
    // A crab crosses most floors, and each that has no snail to eat the crumbs left on its sand
    if (random() < budget.chance.crab || !seabed.snails.some(({ moves }) => moves))
        seabed.crab = { tempo: random(), look: dress(made(lay, 'crab'), paint) };
    return seabed;
}

/** Where each scene starts: in order, the open sand shared out among the gaps between them and the sides, each gap
 * between two scenes at least GAP; `edge` columns in from each side. */
function spread(scenes: Part[], cols: number, edge: number, random: () => number): number[] {
    const free = cols - 2 * edge - scenes.reduce((sum, scene) => sum + scene.width, 0) - GAP * (scenes.length - 1);
    const shares = Array.from({ length: scenes.length + 1 }, () => within(random, SHARE));
    const total = shares.reduce((sum, share) => sum + share, 0);
    let col = edge;
    return scenes.map((scene, i) => {
        col += Math.floor((free * shares[i]!) / total);
        const at = col;
        col += scene.width + GAP;
        return at;
    });
}

/** How many of what comes this many times per 100 columns a floor `cols` wide has. */
const per100 = (cols: number, [least, most]: Range): Range => [(cols / 100) * least, (cols / 100) * most];

/** The footer's sand: grains thickening downwards, and a few shells buried in it, in characters or a motif in
 * pixels or in low poly; one that would lie on another is left out, before its style is drawn. */
function sediment(cols: number, { random, twin, style, budget }: Lay): Sprite {
    const sprite = blank(SEDIMENT.rows, cols);
    const { from, deeper } = budget.grains.sediment;
    sprite.forEach((line, row) =>
        line.forEach((_, col) => {
            if (random() < from + row * deeper)
                line[col] = { ch: random() < SEDIMENT.dot ? '.' : random() < SEDIMENT.colon ? ':' : "'", cls: '' };
        })
    );
    for (let i = 0, n = drawNear(random, per100(cols, budget.buried)); i < n; i++) {
        const cells = trinket(random, random() < budget.chance.shell)[0];
        if (!cells) continue;
        const line = sprite[1 + drawUpTo(random, SEDIMENT.rows - 2)]!;
        const col = drawUpTo(random, cols - cells.length);
        if (line.slice(col, col + cells.length).some(({ cls }) => cls === 'fossil')) continue;
        const drawnAs = style(MOTIF_STYLES);
        if (drawnAs !== 'ascii') {
            const [shell, bead] =
                drawnAs === 'pixel' ? [motifs.shell, motifs.bead] : [facetMotifs.shell, facetMotifs.pebble];
            const motif = (cells[0]!.cls === 'shell' ? shell : bead)(twin);
            line[col] = { ch: cells[0]!.ch, cls: 'fossil', motif };
        } else cells.forEach(({ ch }, j) => (line[col + j] = { ch, cls: 'fossil' }));
    }
    return sprite;
}

/** Every living thing on a floor, from each of its lists: a new list joins here, or the budget never moves it. */
export function livingOf(seabed: Seabed): Living[] {
    const { kelp, anemones, grass, plumes, clams, eyes, snails, hermits, blooms, corals, seahorses, shrimps, chests } =
        seabed;
    return [
        ...kelp,
        ...anemones,
        ...grass,
        ...plumes,
        ...clams,
        ...eyes,
        ...snails,
        ...hermits,
        ...blooms,
        ...corals,
        ...shrimps,
        ...seahorses,
        ...chests
    ];
}

/** Which living things move: each in sight with the budget's chance, and no more than its most, the others still; the
 * snails first, and always, as they eat what is left on the sand. */
function chooseMoving(
    seabed: Seabed,
    { moving: { share, most } }: Budget,
    seen: (col: number) => boolean,
    random: () => number
): void {
    let moving = 0;
    const snails = new Set<Living>(seabed.snails);
    for (const thing of [...snails, ...shuffled(livingOf(seabed), random).filter((other) => !snails.has(other))]) {
        thing.moves = (snails.has(thing) || random() < share) && moving < most && seen(thing.col);
        if (thing.moves) moving++;
    }
}
