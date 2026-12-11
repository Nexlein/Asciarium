// The seabed (docs/adr/0028-the-seabed-is-drawn-at-random.md): composed at random once per visit (compose.ts), drawn
// in place of the floor the page holds without JavaScript (draw.ts), and alive (life.ts). Laid out again only when
// the floor's columns change: a new width or screen, or a column measured at another width.
import { OVERHANG } from '../render.ts';
import { screen } from '../screen.ts';
import { seeded } from '../sim.ts';
import { composeSeabed } from './compose.ts';
import { drawSeabed } from './draw.ts';
import { GRID } from './grid.ts';
import type { DrawnSeabed, SeabedParts } from './draw.ts';
import { startLife } from './life.ts';
import type { Life } from './life.ts';

export interface SeabedHandle {
    /** The tank's new width: the floor is drawn again if its columns changed. */
    layout(width: number): void;
    /** Follows the pause, reduced motion and, when given, whether the seabed is in sight: call it when any changes. */
    sync(shown?: boolean): void;
}

/** How wide a column of the grid is drawn, in pixels: read from the page, which may round the font's advance at
 * this small size (12 px of IBM Plex Mono, 7.2 px by its metrics, is drawn 7 px wide on some systems). 0 for a floor
 * not laid out, under an element not shown. */
function measureCell(floor: HTMLElement): number {
    const probe = document.createElement('pre');
    probe.className = 'seabed-measure';
    probe.textContent = 'x'.repeat(100);
    floor.append(probe);
    const width = probe.getBoundingClientRect().width / 100;
    probe.remove();
    return width;
}

/** The seabed from `seed`, drawn at its first layout: the same seed draws the same floor at a width. */
export function startSeabed(parts: SeabedParts, seed: number): SeabedHandle {
    let drawnFor = '';
    let drawn: DrawnSeabed | undefined;
    let life: Life | undefined;
    let shown = true;
    // Measured once for each pixel ratio, which may round the font another way: again if the floor was not laid out
    let measured = { ratio: 0, cell: 0 };
    const layout = (next: number) => {
        if (!measured.cell || measured.ratio !== window.devicePixelRatio)
            measured = { ratio: window.devicePixelRatio, cell: measureCell(parts.floor) };
        // A floor not laid out takes the narrowest until its next layout
        const cell = measured.cell || GRID.narrowest;
        // Across the floor's plane, which overhangs the tank
        const cols = Math.ceil((next + 2 * OVERHANG) / cell);
        const kind = screen();
        const key = `${cols} ${kind} ${cell.toFixed(2)}`;
        if (key === drawnFor) return;
        drawnFor = key;
        life?.stop();
        drawn?.remove();
        drawn = drawSeabed(composeSeabed(cols, kind, seeded(seed), cell), parts, cell);
        life = startLife(drawn, () => shown);
    };
    const sync = (next = shown) => {
        shown = next;
        life?.sync();
    };
    return { layout, sync };
}
