// The seabed's shapes, shared by the composer that draws a floor (compose.ts), its scenes (scenes.ts) and what draws
// and moves it (draw.ts, life.ts): types only, so none of them imports another for its types. Pure: no page.
import type { CellMotif, Sprite } from './grid.ts';
import type { AnemoneShape } from './pieces.ts';
import type { Look, Paints } from './looks.ts';
import type { Solid } from '../low-poly/solids.ts';
import type { Tint } from './low-poly/tints.ts';
import type { AnemoneDrawing } from './twins.ts';

/** Something alive: where it stands (its foot, in columns and rows from the grid's foot), whether it moves, and its
 * tempo, from 0 (slow) to 1 (quick), which src/tank/seabed/life.ts turns into its pace. */
export interface Living {
    col: number;
    row: number;
    moves: boolean;
    tempo: number;
}

/** A creature drawn in pixels or in low poly (looks.ts): where it stands and how it moves, as any living thing, and how
 * this floor draws it. */
export interface Creature extends Living {
    look: Look;
}

/** A thing in two poses, each drawn in its characters' place. */
interface PosedMotif {
    open: CellMotif;
    shut: CellMotif;
}

/** A rock in low poly, and its colours. */
export interface CutRock {
    solid: Solid<Tint>;
    paints: Paints;
}

export interface Seabed {
    cols: number;
    /** How wide a column is taken to be, in pixels, for sizing what is drawn: the page's, or narrower. */
    column: number;
    /** The still characters, top row first; living things are drawn apart, from the lists below. */
    grid: Sprite;
    /** The sand's height at each column, in rows: the solid sand under the characters. */
    level: number[];
    /** The far dunes' height at each column, in rows. */
    back: number[];
    /** Where each scene stands. */
    scenes: { col: number; width: number }[];
    /** Each rock's foot and height at each of its columns: the solid mass under its characters, or, `cut`, the whole of
     * it in low poly, its colours with it. */
    rocks: { col: number; row: number; profile: number[]; cut?: CutRock }[];
    /** Kelp, some of it further back and darker: how high in rows and the characters it winds with, or in low poly. */
    kelp: ((Living & { height: number; far: boolean; turns: string }) | Creature)[];
    /** Anemones, each in its hues and shape, drawn in one of its styles. */
    anemones: (Living & { hue: number; tip: number; shape: AnemoneShape; drawing: AnemoneDrawing })[];
    grass: ((Living & { sprite: Sprite }) | Creature)[];
    /** Worms' plumes, each a character or, out and drawn in, motifs in pixels; or a whole worm in low poly. */
    plumes: ((Living & { ch: string; hue: number; motifs?: PosedMotif }) | Creature)[];
    clams: Creature[];
    /** Drawn things that stand still: an anchor, a scallop, an urchin, a shrimp curled up. */
    props: { col: number; row: number; look: Look }[];
    shrimps: Creature[];
    /** Eyes in a cave, open, and as they blink: in characters, or as motifs. */
    eyes: (Living & { open: string; shut: string; motifs?: PosedMotif })[];
    snails: Creature[];
    hermits: Creature[];
    /** A garden's corals, whose hues drift: in characters, sponge tubes in pixels, or any in low poly. */
    corals: ((Living & { sprite: Sprite }) | Creature)[];
    /** Sea flowers, open and shut: in characters, or in low poly. */
    blooms: ((Living & { open: Sprite; shut: Sprite }) | Creature)[];
    seahorses: Creature[];
    /** Treasure chests, which open now and then. */
    chests: Creature[];
    /** A crab that crosses the floor now and then, from one side or the other, stopping on the way. */
    crab?: { tempo: number; leftward: boolean; look: Look };
    /** The sand the footer lies in: grains, and a shell or two buried in it. */
    sediment: Sprite;
}
