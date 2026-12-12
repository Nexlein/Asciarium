// The tank's own pixel motifs (docs/adr/0032-ascii-and-pixel-art-mixed.md): the pixel twins of a bubble, of its pop
// and of a speck of snow, each standing in its character's place. Their letters name tones (TONES in rows.ts), so
// they take the colour their character would. The seabed's motifs are its own: src/tank/seabed/motifs.ts. Pure: no
// page.
import type { Random } from '../chance.ts';
import { PIXEL, drawn } from './rows.ts';
import type { Rows } from './rows.ts';

/** A bubble's line, in CSS pixels: the height of its character (.bubble in src/styles/tank.css). */
export const BUBBLE_LINE = 13;

/** How many pixels round a bubble grows at most: as tall as its character, to the nearest pixel, so it keeps as
 * clear of the bar's controls as the character does (src/tank/tank.ts). */
const BUBBLE_MOST = Math.round((BUBBLE_LINE / PIXEL - 1) / 2);

/** A speck of snow: a pixel, now and then two. */
export function speck(random: Random): Rows {
    const kind = random();
    return kind < 0.7 ? ['o'] : kind < 0.85 ? ['oo'] : ['o', 'o'];
}

/** A bubble `radius` pixels round its middle, BUBBLE_MOST at most: its rim, lit at the top left; at none, one
 * pixel. */
export function bubble(radius: number): Rows {
    if (radius > BUBBLE_MOST) return bubble(BUBBLE_MOST);
    if (radius < 1) return ['o'];
    const wide = 2 * radius + 1;
    return drawn(wide, wide, (x, y) => {
        const away = Math.hypot(x - radius, y - radius);
        if (Math.abs(away - radius) > 0.5) return '.';
        return x < radius && y < radius && x + y >= radius - 1 ? 'l' : 'o';
    });
}

/** A bubble popped: sparks round where it was, five pixels across, straight or slanted. */
export function pop(random: Random): Rows {
    const slanted = random() < 0.5;
    return drawn(5, 5, (x, y) => {
        const dx = Math.abs(x - 2);
        const dy = Math.abs(y - 2);
        if (dx + dy === 0) return '.';
        const ray = slanted ? dx === dy : dx === 0 || dy === 0;
        return ray ? (dx + dy > 2 || (!slanted && dx + dy === 2) ? 'l' : 'o') : '.';
    });
}
