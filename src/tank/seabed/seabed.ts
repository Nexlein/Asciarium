// The seabed (docs/adr/0028-the-seabed-is-drawn-at-random.md): composed at random once per visit (compose.ts), drawn
// in place of the floor the page holds without JavaScript (draw.ts), and alive (life.ts). Laid out again only when
// the floor's columns change: a new width or screen, or the mono font come in at another width.
import { OVERHANG, measureAdvance } from '../render.ts';
import { screen } from '../screen.ts';
import { seeded } from '../sim.ts';
import { composeSeabed } from './compose.ts';
import { GRID, drawSeabed } from './draw.ts';
import type { DrawnSeabed, SeabedParts } from './draw.ts';
import { startLife } from './life.ts';
import type { Life } from './life.ts';

export interface SeabedHandle {
    /** The tank's new width: the floor is drawn again if its columns changed. */
    layout(width: number): void;
    /** Follows the pause and reduced motion: call it when either changes. */
    sync(): void;
}

/** Draws the seabed across a tank `width` pixels wide, from `seed`: the same seed draws the same floor at a width. */
export function startSeabed(parts: SeabedParts, width: number, seed: number): SeabedHandle {
    let drawnFor = '';
    let drawn: DrawnSeabed | undefined;
    let life: Life | undefined;
    const layout = (next: number) => {
        const cell = measureAdvance() * GRID.font;
        // Across the floor's plane, which overhangs the tank
        const cols = Math.ceil((next + 2 * OVERHANG) / cell);
        const kind = screen();
        const key = `${cols} ${kind} ${cell.toFixed(2)}`;
        if (key === drawnFor) return;
        drawnFor = key;
        life?.stop();
        drawn?.remove();
        drawn = drawSeabed(composeSeabed(cols, kind, seeded(seed)), parts, cell);
        life = startLife(drawn);
    };
    layout(width);
    return { layout, sync: () => life?.sync() };
}
