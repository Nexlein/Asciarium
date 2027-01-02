// The seabed's creatures, plants and things as one floor shows them, in either style they are drawn in: in pixels, a
// figure (pixels.ts) or, for what grows, a drawing that takes the visit's light (relief/growth.ts), or a model in low
// poly (low-poly/model.ts); in colours drawn for it (docs/adr/0030-the-decor-is-generated-from-rules.md) and, if it
// faces a way, either way. src/tank/seabed/draw.ts puts it in the page. Pure: no page.
import { drawUpTo } from '../world/chance.ts';
import type { Random } from '../world/chance.ts';
import type { Solid } from '../low-poly/solids.ts';
import type { Paint } from '../low-poly/tones.ts';
import { colour } from '../pixel-art/dyes.ts';
import type { Relief } from '../low-poly/relief.ts';
import { PIXEL } from '../pixel-art/rows.ts';
import type { Palette, Pixels } from '../pixel-art/rows.ts';
import { GRID } from './grid.ts';
import { solidOf } from './low-poly/model.ts';
import type { Model } from './low-poly/model.ts';
import { tintsOf } from '../low-poly/tints.ts';
import type { Tint } from '../low-poly/tints.ts';
import { figureSize, rowsOf } from './pixels.ts';
import type { Figure } from './pixels.ts';
import type { Growth } from './relief/growth.ts';

/** A thing drawn in one style or the other. */
export type Thing = Figure | Growth | Model;

/** The colours of what takes the visit's light, by the names its faces or its pixels give them. */
export type Paints = Readonly<Record<Tint, Paint>>;

/** A drawing in low poly, and what paints it. */
export interface Painted {
    solid: Solid<Tint>;
    paints: Paints;
}

/** A drawing in pixels that takes the visit's light, and what paints it. */
export interface Shaded {
    relief: Relief<Tint>;
    paints: Paints;
}

/** A thing as one floor draws it: its colours, whether it is turned to face the other way, and how much of its foot is
 * under the sand, in rows of pixels or in a model's own units. */
export type Look = { turned: boolean; sunk: number } & (
    { thing: Figure; palette: Palette } | { thing: Growth | Model; paints: Paints }
);

/** How far a creature that roams, a snail or a shrimp, goes the way it faces and back, in columns: the sand is
 * levelled under it that far. */
export const ROAM = 2;

/** A look for this thing: its colours, either way if it faces one, and sunk in the sand by up to as much as it may
 * be. */
export function dress(thing: Thing, random: Random): Look {
    const isTurned = () => thing.facing !== 'front' && random() < 0.5;
    const { sinks = 0 } = thing;
    if ('dyes' in thing)
        return {
            thing,
            palette: colour(thing, random),
            turned: isTurned(),
            sunk: sinks ? drawUpTo(random, sinks) : 0
        };
    return { thing, paints: tintsOf(random, thing.hue), turned: isTurned(), sunk: sinks * random() };
}

/** Whether a look faces left: a creature that moves goes the way it faces. */
export function facesLeft({ thing, turned }: Look): boolean {
    return (thing.facing === 'left') !== turned;
}

/** A pose of a look, turned if it is, without what of it is under the sand, on whose line it stands as cut: in pixels,
 * or in low poly. */
export function pose(look: Look, index = 0): Pixels | Shaded | Painted {
    const { turned, sunk } = look;
    if ('palette' in look) return { rows: rowsOf(look.thing, index, turned, sunk), palette: look.palette };
    const { thing, paints } = look;
    // What grows faces no way, and stands on the sand
    if ('reliefs' in thing) return { relief: thing.reliefs[index] ?? thing.reliefs[0], paints };
    return { solid: solidOf(thing, index, turned, sunk), paints };
}

/** How wide and how high a thing is, in pixels. */
export function sizeOf(thing: Thing): { wide: number; high: number } {
    if ('dyes' in thing) return figureSize(thing);
    if (!('reliefs' in thing)) return thing.poses[0];
    const [{ wide, high }] = thing.reliefs;
    return { wide: wide * PIXEL, high: high * PIXEL };
}

/** How many grid columns and rows a thing takes, rounded up, over columns `column` pixels wide. */
export function cellsOf(thing: Thing, column: number): { cols: number; rows: number } {
    const { wide, high } = sizeOf(thing);
    return { cols: Math.ceil(wide / column), rows: Math.ceil(high / GRID.line) };
}
