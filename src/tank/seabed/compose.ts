// The seabed, drawn at random for each visit (docs/adr/0028-the-seabed-is-drawn-at-random.md): sand of a drawn kind,
// a few scenes spread along it with open sand between (src/tank/seabed/scenes.ts), small things on the open sand, a
// crab that crosses now and then, the far dunes, and the sediment the footer lies in. Every count, size and chance
// comes from the screen's budget (budget.ts). The hues come from a sequence of their own, seeded from the floor's, so
// a change to the colours never moves a thing; the twins' motifs and figures from another
// (docs/adr/0032-ascii-and-pixel-art-mixed.md). Pure: no page; src/tank/seabed/draw.ts puts it in the page.
import { OVERHANG } from '../bounds.ts';
import type { Screen } from '../screen.ts';
import { clamp } from '../world/sim.ts';
import { between, drawOne, seeded, shuffled } from '../world/chance.ts';
import { styler } from '../world/mix.ts';
import type { Mix } from '../world/mix.ts';
import * as motifs from './motifs.ts';
import { BUDGET } from './budget.ts';
import type { Budget } from './budget.ts';
import { GRID, blank } from './grid.ts';
import type { Sprite } from './grid.ts';
import { createGround, farDunes } from './ground.ts';
import { crab, hermit, shrimp } from './figures.ts';
import { ROAM, dress } from './pixels.ts';
import type { Rows } from '../pixel-art/rows.ts';
import type { Look } from './pixels.ts';
import { SHELL_SHARE, trinket } from './pieces.ts';
import type { AnemoneShape } from './pieces.ts';
import type { AnemoneDrawing } from './twins.ts';
import { ANEMONE, anemoneBed, creature, garden, meadow, posy, reef, star, trinketPart, wreck } from './scenes.ts';
import type { Lay, Part } from './scenes.ts';

/** Something alive: where it stands (its foot, in columns and rows from the grid's foot), whether it moves, and its
 * tempo, from 0 (slow) to 1 (quick), which src/tank/seabed/life.ts turns into its pace. */
export interface Living {
    col: number;
    row: number;
    moves: boolean;
    tempo: number;
}

/** A pixel creature (pixels.ts): where it stands and how it moves, as any living thing, and how this floor draws it. */
export interface Creature extends Living {
    look: Look;
}

export interface Seabed {
    cols: number;
    /** How wide a column is taken to be, in pixels, for sizing the pixel figures: the page's, or narrower. */
    column: number;
    /** The still characters, top row first; living things are drawn apart, from the lists below. */
    grid: Sprite;
    /** The sand's height at each column, in rows: the solid sand under the characters. */
    level: number[];
    /** The far dunes' height at each column, in rows. */
    back: number[];
    /** Where each scene stands. */
    scenes: { col: number; width: number }[];
    /** Each rock's foot and height at each of its columns: the solid mass under its characters. */
    rocks: { col: number; row: number; profile: number[] }[];
    /** Kelp, some of it further back and darker, and the characters it winds with. */
    kelp: (Living & { height: number; far: boolean; turns: string })[];
    /** Anemones, each in its hues and shape, drawn in characters, in pixels or mixed. */
    anemones: (Living & { hue: number; tip: number; shape: AnemoneShape; drawing: AnemoneDrawing })[];
    grass: (Living & { sprite: Sprite })[];
    /** Worms' plumes, each a character or, out and drawn in, motifs in pixels. */
    plumes: (Living & { ch: string; hue: number; motifs?: { open: Rows; shut: Rows } })[];
    clams: Creature[];
    /** Pixel things that stand still: an anchor, a scallop, an urchin. */
    props: { col: number; row: number; look: Look }[];
    shrimps: Creature[];
    /** Eyes in a cave, open, and as they blink: in characters, or in pixels. */
    eyes: (Living & { open: string; shut: string; motifs?: { open: Rows; shut: Rows } })[];
    snails: Creature[];
    hermits: Creature[];
    /** A garden's corals, whose hues drift: in characters, or sponge tubes in pixels. */
    corals: (Living & ({ sprite: Sprite } | { look: Look }))[];
    /** Sea flowers, open and shut. */
    blooms: (Living & { open: Sprite; shut: Sprite })[];
    seahorses: Creature[];
    /** Treasure chests, which open now and then. */
    chests: Creature[];
    /** A crab that crosses the floor now and then, from one side or the other, stopping on the way. */
    crab?: { tempo: number; leftward: boolean; look: Look };
    /** The sand the footer lies in: grains, and a shell or two buried in it. */
    sediment: Sprite;
}

/** The grid's rows: the highest a rock and what stands on it reach, over the highest dune. */
const ROWS = 24;
/** The footer's sediment, in rows. */
const SEDIMENT = 10;
/** How far the scenes keep from the floor's sides, less the budget's overhang, and from each other, in columns. */
const SIDE = 3;
const GAP = 2;

/** Sets the twins' sequence apart from the hues', seeded the same. */
const TWIN_SALT = 0x51ed_270b;

/** The floor of a tank `cols` characters wide, on this screen, drawn with `random`, its columns `cell` pixels wide,
 * what may be drawn in characters or pixels drawn by the visit's `mix`. */
export function composeSeabed(cols: number, screen: Screen, random: () => number, cell: number, mix: Mix): Seabed {
    const budget = BUDGET[screen];
    // Drawn first, so the shapes after it are the same whatever the hues draw
    const seed = Math.floor(random() * 2 ** 31);
    const paint = seeded(seed);
    // Each piece's style, from the twins' sequence: in characters once the floor holds the most it may otherwise
    const twin = seeded(seed ^ TWIN_SALT);
    const styles = styler(mix, twin, budget.pixels);
    const { style } = styles;
    // A part measured, and the room its styles spent, given back if it is never laid
    const measured = (make: () => Part) => {
        const before = styles.spent();
        const part = make();
        return { ...part, spent: styles.spent() - before };
    };
    const ground = createGround(cols, ROWS, random);
    const seabed: Seabed = {
        cols,
        column: Math.min(cell, GRID.narrowest),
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

    // The scenes: about one per so many columns, of kinds in a drawn order so a floor has a little of each, now and
    // then one twice; one that would not fit beside those before it gives way to the next
    const count = clamp(
        Math.round(cols / budget.scenes.columnsEach + between(random, -0.7, 0.7)),
        budget.scenes.least,
        budget.scenes.most
    );
    const edge = SIDE - budget.overhang;
    const inside = cols - 2 * edge;
    const kept: (Part & { spent: number })[] = [];
    let used = 0;
    let hasReef = false;
    const kinds = shuffled([reef, garden, wreck, meadow, drawOne(random, [garden, wreck, meadow] as const)], random);
    for (const make of kinds) {
        if (kept.length === count) break;
        const scene = measured(() => make(lay));
        // A reef as wide as a narrow phone's floor would have its anemone out of sight on both sides
        if (used + scene.width + GAP * kept.length > inside || (make === reef && scene.width > cols - 2 * SIDE - 2)) {
            styles.refund(scene.spent);
            continue;
        }
        kept.push(scene);
        used += scene.width;
        hasReef ||= make === reef;
    }
    const scenes = shuffled(kept, random);
    // Without a reef, an anemone of its own between the first scene and the next, all of them in sight so it is: the
    // widest scenes give way to it if it does not fit
    // Measured as the scenes are, though it draws its style only once laid, and is never given back
    const bed = hasReef ? undefined : measured(() => anemoneBed(lay));
    if (bed) {
        while (scenes.length > 0 && used + bed.width + GAP * scenes.length > cols - 2 * SIDE) {
            const widest = scenes.reduce((most, scene) => (scene.width > most.width ? scene : most));
            scenes.splice(scenes.indexOf(widest), 1);
            used -= widest.width;
            styles.refund(widest.spent);
        }
        scenes.splice(1, 0, bed);
    }
    spread(scenes, cols, bed ? SIDE : edge, random).forEach((col, i) => {
        const scene = scenes[i]!;
        scene.put(col);
        // The anemone's bed is open sand, not a scene
        if (scene !== bed) seabed.scenes.push({ col, width: scene.width });
    });

    // The open sand: in sight, at least in part, so nothing is drawn, nor any of the budget spent, where none can see
    // it; clear of the scenes, of the anemones' tentacles and of what was laid on it before. Each thing laid there
    // stands on sand levelled under it.
    const taken = [...seabed.scenes];
    const open = (col: number, width: number) =>
        col >= 1 &&
        col + width < cols &&
        col + width - 1 >= tank.from &&
        col <= tank.to &&
        taken.every((span) => col + width + 1 < span.col || col > span.col + span.width + 1) &&
        seabed.anemones.every((spot) => col + width - 1 < spot.col - ANEMONE.reach || col > spot.col + ANEMONE.reach);
    // Laid where it fits, a column drawn among those open, if any; else its styles' room given back
    const layOpen = (thing: Part & { spent: number }) => {
        const col = drawOne(
            random,
            Array.from({ length: cols }, (_, at) => at).filter((at) => open(at, thing.width))
        );
        if (col === undefined) return styles.refund(thing.spent);
        ground.settle(col, thing.width);
        taken.push({ col, width: thing.width });
        thing.put(col);
    };
    // Now and then a shrimp, with room to scuttle either way, and a hermit crab, each somewhere it fits
    for (const [figure, chance, roam, list] of [
        [shrimp, budget.chance.shrimp, ROAM, seabed.shrimps],
        [hermit, budget.chance.hermit, 0, seabed.hermits]
    ] as const) {
        if (random() < chance) layOpen(measured(() => creature(lay, figure(random), list, roam)));
    }
    // Small things: a starfish, a few flowers, pebbles or a shell
    for (let i = 0, n = Math.round((cols / 100) * budget.trinkets); i < n; i++) {
        const kind = random();
        layOpen(measured(() => (kind < 0.25 ? star(lay) : kind < 0.55 ? posy(lay) : trinketPart(lay))));
    }

    if (random() < budget.chance.crab)
        seabed.crab = { tempo: random(), leftward: random() < 0.5, look: dress(crab(random), paint) };
    seabed.sediment = sediment(cols, lay);
    chooseMoving(seabed, budget, seen, random);
    return seabed;
}

/** Where each scene starts: in order, the open sand shared out among the gaps between them and the sides, each gap
 * between two scenes at least GAP; `edge` columns in from each side. */
function spread(scenes: Part[], cols: number, edge: number, random: () => number): number[] {
    const free = cols - 2 * edge - scenes.reduce((sum, scene) => sum + scene.width, 0) - GAP * (scenes.length - 1);
    const shares = Array.from({ length: scenes.length + 1 }, () => 0.5 + random());
    const total = shares.reduce((sum, share) => sum + share, 0);
    let col = edge;
    return scenes.map((scene, i) => {
        col += Math.floor((free * shares[i]!) / total);
        const at = col;
        col += scene.width + GAP;
        return at;
    });
}

/** The footer's sand: grains thickening downwards, and a shell or two buried in it, in characters or a motif in
 * pixels; one that would lie on another is left out, before its style is drawn. */
function sediment(cols: number, { random, twin, style }: Lay): Sprite {
    const sprite = blank(SEDIMENT, cols);
    sprite.forEach((line, row) =>
        line.forEach((_, col) => {
            if (random() < 0.08 + row * 0.05)
                line[col] = { ch: random() < 0.6 ? '.' : random() < 0.6 ? ':' : "'", cls: '' };
        })
    );
    for (let i = 0; i < 2 + Math.floor(random() * 2); i++) {
        const [cells] = trinket(random, random() < SHELL_SHARE);
        const line = sprite[1 + Math.floor(random() * (SEDIMENT - 1))]!;
        const col = Math.floor(random() * (cols - cells!.length + 1));
        if (line.slice(col, col + cells!.length).some(({ cls }) => cls === 'fossil')) continue;
        if (style(['ascii', 'pixel']) === 'pixel') {
            const motif = cells![0]!.cls === 'shell' ? motifs.shell(twin) : motifs.bead(twin);
            line[col] = { ch: cells![0]!.ch, cls: 'fossil', motif };
        } else cells!.forEach(({ ch }, j) => (line[col + j] = { ch, cls: 'fossil' }));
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

/** Which living things move: each in sight with the budget's chance, and no more than its most, the others still. */
function chooseMoving(
    seabed: Seabed,
    { moving: { share, most } }: Budget,
    seen: (col: number) => boolean,
    random: () => number
): void {
    let moving = 0;
    for (const thing of shuffled(livingOf(seabed), random)) {
        thing.moves = random() < share && moving < most && seen(thing.col);
        if (thing.moves) moving++;
    }
}
