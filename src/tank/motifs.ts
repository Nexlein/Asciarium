// Pixel motifs (docs/adr/0032-ascii-and-pixel-art-mixed.md): the pixel twins of single characters, a bead, a star, a
// flower, a speck of snow, a bubble, each drawn from rules with its own variants, as the characters are drawn from
// their families (src/tank/glyphs.ts). One stands in a character's place, so it fits the columns the character takes.
// Its letters name tones, not colours: the page draws them in the colour the character would take, lighter or
// darker, so a motif follows the theme, a hue's drift and forced colours as the characters do. Pure: no page.
import type { Random } from './chance.ts';
import type { Rows } from './seabed/pixels.ts';

/** How many pixels a character's place holds: across a column, and up a row (src/tank/seabed/grid.ts: 7 px or more
 * a column, 12 px a row, 2 px a pixel). */
export const FITS = { across: 3, up: 6 } as const;

/** The tones a motif's letters name: in the character's colour, lighter, darker, or an anemone's tip colour; '.'
 * clear. */
export const TONES = { o: 'colour', l: 'light', d: 'dark', t: 'tip' } as const;

/** Rows `wide` pixels by `high`, each pixel's letter from `at`. */
function drawn(wide: number, high: number, at: (x: number, y: number) => string): Rows {
    return Array.from({ length: high }, (_row, y) => Array.from({ length: wide }, (_column, x) => at(x, y)).join(''));
}

/** A round blob two or three pixels across, lit at its top left now and then: a bead, a polyp, a core, a grain. */
export function bead(random: Random): Rows {
    const lit = random() < 0.6;
    if (random() < 0.5) return lit ? ['lo', 'oo'] : ['oo', 'oo'];
    // Three across: a plus, or a square cut at a corner or two
    const full = random() < 0.4;
    return drawn(3, 3, (x, y) => {
        const corner = x !== 1 && y !== 1;
        if (corner && (!full || random() < 0.5)) return '.';
        return lit && x + y === (corner ? 0 : 1) ? 'l' : 'o';
    });
}

/** An anemone core's height in pixels: a core character's ink, from its tentacles' feet to the sand. */
const CORE_HIGH = 6;

/** An anemone's core: a column four or five pixels across and as tall as a core character, from its tentacles' feet
 * to the sand, its top rounded, lit down its left, shaded down its right. Not in a character's place. */
export function core(random: Random): Rows {
    const wide = random() < 0.5 ? 4 : 5;
    return drawn(wide, CORE_HIGH, (x, y) => {
        const end = x === 0 || x === wide - 1;
        if (y === 0 && end) return '.';
        if (x === 1) return 'l';
        return x === wide - 1 ? 'd' : 'o';
    });
}

/** A star three pixels across, its heart lit: arms straight, slanted or both, one or two of them missing now and
 * then. */
export function star(random: Random): Rows {
    const kind = random();
    const straight = kind < 0.7;
    const slanted = kind > 0.4;
    let arms = 0;
    const rows = drawn(3, 3, (x, y) => {
        if (x === 1 && y === 1) return 'l';
        const isStraight = x === 1 || y === 1;
        if (!(isStraight ? straight : slanted)) return '.';
        // Three arms at least: the first three always
        if (arms++ >= 3 && random() < 0.15) return '.';
        return 'o';
    });
    return rows;
}

/** An open flower: petals round a darker heart, three pixels across, the slanted ones there or not. */
export function flower(random: Random): Rows {
    const slanted = drawn(2, 2, () => (random() < 0.5 ? 'o' : '.'));
    return drawn(3, 3, (x, y) => {
        if (x === 1 && y === 1) return 'd';
        if (x === 1 || y === 1) return 'o';
        return slanted[y >> 1]![x >> 1]!;
    });
}

/** A flower shut: a bud one or two pixels across, two high, its tip lit. */
export function bud(random: Random): Rows {
    return random() < 0.5 ? ['l', 'o'] : ['lo', 'oo'];
}

/** A shell: a fan of ribs, light and dark by turns, over its hinge. */
export function shell(random: Random): Rows {
    const first = random() < 0.5 ? 'o' : 'l';
    const other = first === 'o' ? 'l' : 'o';
    return [`${first}${other}${first}`, random() < 0.5 ? '.d.' : 'ddd'];
}

/** A worm's plume: a stem three to five pixels high, its tip lit, barbs either side now and then. */
export function plume(random: Random): Rows {
    const high = 3 + Math.floor(random() * 3);
    return drawn(3, high, (x, y) => {
        if (x === 1) return y === 0 ? 'l' : 'o';
        return y > 0 && y < high - 1 && random() < 0.6 ? 'l' : '.';
    });
}

/** Eyes across `columns` characters: two of one size, one or two pixels each, a gap between, open lit; shut, a dark
 * line where their foot was. */
export function eyes(random: Random, columns: number): { open: Rows; shut: Rows } {
    const size = random() < 0.5 ? 1 : 2;
    const gap = Math.min(FITS.across * columns - 2 * size, 1 + Math.floor(random() * 2));
    const row = (eye: string) => eye + '.'.repeat(gap) + eye;
    const open = size === 1 ? [row('l')] : [row('ll'), row('lo')];
    return { open, shut: [...open.slice(1).map((line) => '.'.repeat(line.length)), row('d'.repeat(size))] };
}

/** A speck of snow or sand: a pixel, now and then two. */
export function speck(random: Random): Rows {
    const kind = random();
    return kind < 0.7 ? ['o'] : kind < 0.85 ? ['oo'] : ['o', 'o'];
}

/** A bubble `radius` pixels round its middle: its rim, lit at the top left; at none, one pixel. */
export function bubble(radius: number): Rows {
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
