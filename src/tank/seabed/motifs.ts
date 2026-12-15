// The seabed's pixel motifs (docs/adr/0032-ascii-and-pixel-art-mixed.md): the pixel twins of single characters, a
// bead, a star, a flower, a bud, a shell, a plume, eyes, each drawn from rules with its own variants, as the characters
// are drawn from their families (src/tank/world/glyphs.ts). One stands in a character's place, so it fits the columns
// the character takes (FITS in grid.ts). Its letters name tones, not colours (TONES in src/tank/pixel-art/rows.ts): the
// page draws them in the colour the character would take, lighter or darker, so a motif follows the theme, a hue's
// drift and forced colours as the characters do. Pure: no page.
import type { Random } from '../world/chance.ts';
import { drawn } from '../pixel-art/rows.ts';
import type { Rows } from '../pixel-art/rows.ts';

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

/** A star three pixels across, its heart lit: arms straight, slanted or both, one or two of them missing now and
 * then. */
export function star(random: Random): Rows {
    const kind = random();
    const straight = kind < 0.7;
    const slanted = kind > 0.4;
    let arms = 0;
    return drawn(3, 3, (x, y) => {
        if (x === 1 && y === 1) return 'l';
        const isStraight = x === 1 || y === 1;
        if (!(isStraight ? straight : slanted)) return '.';
        // Three arms at least: the first three always
        if (arms++ >= 3 && random() < 0.15) return '.';
        return 'o';
    });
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

/** A worm's plume, out and drawn in: out, a stem three to five pixels high, its tip lit, barbs either side now and
 * then; drawn in, only its foot, where it stood. */
export function plume(random: Random): { open: Rows; shut: Rows } {
    const high = 3 + Math.floor(random() * 3);
    const open = drawn(3, high, (x, y) => {
        if (x === 1) return y === 0 ? 'l' : 'o';
        return y > 0 && y < high - 1 && random() < 0.6 ? 'l' : '.';
    });
    return { open, shut: open.map((row, y) => (y < high - 1 ? '.'.repeat(row.length) : row)) };
}

/** Eyes across the two characters they take: two of one size, one or two pixels each, one or two apart, open lit;
 * shut, a dark line where their foot was. */
export function eyes(random: Random): { open: Rows; shut: Rows } {
    const size = random() < 0.5 ? 1 : 2;
    const gap = 1 + Math.floor(random() * 2);
    const row = (eye: string) => eye + '.'.repeat(gap) + eye;
    const open = size === 1 ? [row('l')] : [row('ll'), row('lo')];
    return { open, shut: [...open.slice(1).map((line) => '.'.repeat(line.length)), row('d'.repeat(size))] };
}
