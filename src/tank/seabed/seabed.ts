// The seabed (docs/adr/0028-the-seabed-is-drawn-at-random.md): composed at random once per visit (compose.ts), drawn
// in place of the floor the page holds without JavaScript (draw.ts), and alive (life.ts). Laid out again only when
// the floor's columns change: a new width or screen, or a column measured at another width.
import { OVERHANG } from '../screen/bounds.ts';
import type { Tank } from '../world/sim.ts';
import { screen } from '../screen/screen.ts';
import { seeded } from '../world/chance.ts';
import { composeSeabed } from './compose.ts';
import { drawSeabed } from './draw.ts';
import type { Grazed, Morsel } from './life/grazing.ts';
import { GRID } from './grid.ts';
import type { SeabedParts } from './draw.ts';
import type { DrawnSeabed, Leaning } from './drawn.ts';
import { startLife } from './life/life.ts';
import type { Life } from './life/life.ts';
import type { Mix } from '../world/mix.ts';

export interface SeabedHandle {
    /** The tank's new width: the floor is drawn again if its columns changed. */
    layout(width: number): void;
    /** Follows the pause, reduced motion and, when given, whether the seabed is in sight: call it when any changes. */
    sync(shown?: boolean): void;
    /** Where crumbs rest, in the tank's pixels: the sand's top, or a rock's, as laid out; none before the floor is
     * drawn. Reads the page: at a layout only. */
    sand(): Tank['sand'];
    /** What stands on the floor and leans in a current. */
    leaning(): readonly Leaning[];
    /** What lives on the floor does of the crumbs on its sand, in the tank's pixels. */
    graze(crumbs: readonly Morsel[]): Grazed;
}

/** How wide a column of the grid is drawn, in pixels: read from the page, which may round the font's advance at
 * this small size (12 px of IBM Plex Mono, 7.2 px by its metrics, is drawn 7 px wide on some systems). 0 for a floor
 * not laid out, under an element not shown. */
export function measureCell(floor: HTMLElement): number {
    const probe = document.createElement('pre');
    probe.className = 'seabed-measure';
    probe.textContent = 'x'.repeat(100);
    floor.append(probe);
    const width = probe.getBoundingClientRect().width / 100;
    probe.remove();
    return width;
}

/** The seabed from `seed`, drawn at its first layout in the visit's `mix`: the same seed draws the same floor at a
 * width. */
export function startSeabed(parts: SeabedParts, seed: number, mix: Mix): SeabedHandle {
    let drawnFor = '';
    let drawn: DrawnSeabed | undefined;
    let life: Life | undefined;
    let shown = true;
    const layout = (next: number) => {
        // Measured at each layout: a zoom or the visitor's own text spacing draws the font another width. A floor not
        // laid out takes the narrowest until its next layout
        const cell = measureCell(parts.floor) || GRID.narrowest;
        // Across the floor's plane, which overhangs the tank
        const cols = Math.ceil((next + 2 * OVERHANG) / cell);
        const kind = screen();
        const key = `${cols} ${kind} ${cell.toFixed(2)}`;
        if (key === drawnFor) return;
        drawnFor = key;
        life?.stop();
        drawn?.remove();
        drawn = drawSeabed(composeSeabed(cols, kind, seeded(seed), cell, mix), parts, cell);
        life = startLife(drawn, () => shown);
    };
    const sync = (next = shown) => {
        shown = next;
        life?.sync();
    };
    /** The grid's foot, in the tank's pixels, as last laid out: `sand` reads it, `graze` counts from it. */
    let foot = 0;
    const sand = (): Tank['sand'] => {
        if (!drawn) return undefined;
        const { layer, cell, tops } = drawn.sand;
        // The plane overhangs the tank: its foot is OVERHANG under the tank's
        foot = layer.offsetHeight - OVERHANG - GRID.base;
        return { left: -OVERHANG, step: cell, tops: tops.map((rows) => foot - rows * GRID.line) };
    };
    const graze = (crumbs: readonly Morsel[]): Grazed =>
        life?.graze(crumbs.map(({ id, x, y }) => ({ id, x: x + OVERHANG, y: y - foot }))) ?? { eaten: [], awaited: [] };
    return { layout, sync, sand, leaning: () => drawn?.leaning ?? [], graze };
}
