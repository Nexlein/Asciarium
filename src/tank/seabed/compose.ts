// The seabed, drawn at random for each visit (docs/adr/0028-the-seabed-is-drawn-at-random.md): sand in dunes, a few
// scenes spread along it with open sand between (src/tank/seabed/scenes.ts), small things on the open sand, a crab
// that crosses now and then, the far dunes, and the sediment the footer lies in. Every count, size and chance comes
// from the screen's budget (budget.ts). The hues come from a sequence of their own, seeded from the floor's, so a
// change to the colours never moves a thing. Pure: no page; src/tank/seabed/draw.ts puts it in the page.
import type { Screen } from '../screen.ts';
import { between, clamp, seeded, shuffled } from '../sim.ts';
import { BUDGET } from './budget.ts';
import type { Budget } from './budget.ts';
import { blank, widthOf } from './grid.ts';
import type { Sprite } from './grid.ts';
import { createGround } from './ground.ts';
import { starfish, trinket } from './pieces.ts';
import { anemone, garden, reef, wreck } from './scenes.ts';
import type { Lay, Scene } from './scenes.ts';

/** Something alive: where it stands (its foot, in columns and rows from the grid's foot), whether it moves, and its
 * tempo, from 0 (slow) to 1 (quick), which src/tank/seabed/life.ts turns into its pace. */
export interface Living {
    col: number;
    row: number;
    moves: boolean;
    tempo: number;
}

export interface Seabed {
    cols: number;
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
    kelp: (Living & { height: number })[];
    anemones: (Living & { hue: number; tip: number })[];
    grass: (Living & { sprite: Sprite })[];
    plumes: (Living & { ch: string; hue: number })[];
    clams: Living[];
    eyes: Living[];
    snails: Living[];
    seahorses: Living[];
    /** A crab that crosses the floor now and then, from one side or the other. */
    crab?: { tempo: number; leftward: boolean };
    /** The sand the footer lies in: grains, and a shell or two buried in it. */
    sediment: Sprite;
}

/** The grid's rows: the highest a rock and what stands on it reach, over the highest dune. */
const ROWS = 18;
/** The footer's sediment, in rows. */
const SEDIMENT = 7;
/** How far the scenes keep from the floor's sides, less the budget's overhang, and from each other, in columns. The
 * floor overhangs the tank by a little less than SIDE on each side (OVERHANG in src/tank/render.ts). */
const SIDE = 3;
const GAP = 2;

/** The floor of a tank `cols` characters wide, on this screen, drawn with `random`. */
export function composeSeabed(cols: number, screen: Screen, random: () => number): Seabed {
    const budget = BUDGET[screen];
    // Drawn first, so the shapes after it are the same whatever the hues draw
    const paint = seeded(Math.floor(random() * 2 ** 31));
    const ground = createGround(cols, ROWS, random);
    const seabed: Seabed = {
        cols,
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
        eyes: [],
        snails: [],
        seahorses: [],
        sediment: []
    };
    const lay: Lay = { ground, random, paint, budget, seabed };

    // The scenes: one per so many columns, of kinds in a drawn order so a floor has a little of each; one that would
    // not fit beside those before it gives way to the next
    const count = clamp(Math.round(cols / budget.scenes.columnsEach), budget.scenes.least, budget.scenes.most);
    const edge = SIDE - budget.overhang;
    const kept: Scene[] = [];
    let used = 0;
    for (const make of [...shuffled([reef, garden, wreck], random), random() < 0.5 ? reef : garden]) {
        if (kept.length === count) break;
        const scene = make(lay);
        if (used + scene.width + GAP * kept.length > cols - 2 * edge) continue;
        kept.push(scene);
        used += scene.width;
    }
    const scenes = shuffled(kept, random);
    spread(scenes, cols, edge, random).forEach((col, i) => {
        const scene = scenes[i]!;
        scene.place(col);
        seabed.scenes.push({ col, width: scene.width });
    });

    // Bubbles rise from the anemones: a floor whose scenes hold none in sight, cut at a phone's edges or never drawn,
    // takes one in its widest stretch of open sand
    if (!seabed.anemones.some(({ col }) => col >= SIDE && col < cols - SIDE))
        anemone(lay, widestOpen(seabed.scenes, cols));

    // Small things on the open sand, clear of the scenes and the anemones' tentacles, each on sand levelled under it
    const open = (col: number, width: number) =>
        seabed.scenes.every((scene) => col + width + 1 < scene.col || col > scene.col + scene.width + 1) &&
        seabed.anemones.every((spot) => col + width + 3 < spot.col || col > spot.col + 4);
    for (let i = 0, n = Math.round((cols / 100) * budget.trinkets); i < n; i++) {
        const thing = random() < 0.3 ? starfish() : trinket(random);
        const col = Math.round(between(random, 1, cols - 3));
        const width = widthOf(thing);
        if (!open(col, width)) continue;
        ground.settle(col, width);
        ground.stamp(thing, col, ground.surface(col));
    }

    if (random() < budget.chance.crab) seabed.crab = { tempo: random(), leftward: random() < 0.5 };
    seabed.sediment = sediment(cols, random);
    chooseMoving(seabed, budget, random);
    return seabed;
}

/** Where each scene starts: in order, the open sand shared out among the gaps between them and the sides, each gap
 * between two scenes at least GAP; `edge` columns in from each side. */
function spread(scenes: Scene[], cols: number, edge: number, random: () => number): number[] {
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

/** The middle of the widest stretch of open sand between the scenes and the floor's sides, in sight. */
function widestOpen(scenes: Seabed['scenes'], cols: number): number {
    const edges = [0, ...scenes.flatMap(({ col, width }) => [col, col + width]), cols];
    let best = { from: 0, to: 0 };
    for (let i = 0; i < edges.length; i += 2)
        if (edges[i + 1]! - edges[i]! > best.to - best.from) best = { from: edges[i]!, to: edges[i + 1]! };
    return clamp(Math.floor((best.from + best.to) / 2), SIDE, cols - SIDE - 1);
}

/** The far dunes: a slower swell, higher, behind everything. */
function farDunes(cols: number, random: () => number): number[] {
    const long = { k: (2 * Math.PI) / between(random, 130, 230), phase: between(random, 0, 7) };
    const short = { k: (2 * Math.PI) / between(random, 45, 80), phase: between(random, 0, 7) };
    return Array.from(
        { length: cols },
        (_, col) => 3.2 + 2.4 * Math.sin(col * long.k + long.phase) + 0.7 * Math.sin(col * short.k + short.phase)
    );
}

/** The footer's sand: grains thickening downwards, and a shell or two buried in it. */
function sediment(cols: number, random: () => number): Sprite {
    const sprite = blank(SEDIMENT, cols);
    sprite.forEach((line, row) =>
        line.forEach((_, col) => {
            if (random() < 0.08 + row * 0.05)
                line[col] = { ch: random() < 0.6 ? '.' : random() < 0.6 ? ':' : "'", cls: 'grain' };
        })
    );
    for (let i = 0; i < 2 + Math.floor(random() * 2); i++) {
        const [cell] = trinket(random)[0]!;
        sprite[1 + Math.floor(random() * (SEDIMENT - 1))]![Math.floor(random() * cols)] = {
            ch: cell!.ch,
            cls: 'fossil'
        };
    }
    return sprite;
}

/** Which living things move: each with the budget's chance, and no more than its most, the others drawn still. */
function chooseMoving(seabed: Seabed, { moving: { share, most } }: Budget, random: () => number): void {
    const { kelp, anemones, grass, plumes, clams, eyes, snails, seahorses } = seabed;
    const all = [...kelp, ...anemones, ...grass, ...plumes, ...clams, ...eyes, ...snails, ...seahorses];
    let moving = 0;
    for (const thing of shuffled(all, random)) {
        thing.moves = moving < most && random() < share;
        if (thing.moves) moving++;
    }
}
