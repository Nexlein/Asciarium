// The characters the decor's generators draw from, by family (docs/adr/0030-the-decor-is-generated-from-rules.md): a
// piece takes its characters from a family, not from a list of finished shapes, so no two floors repeat a model. Every
// one lies in the mono font's Latin or box-drawing files (IBM Plex Mono: src/styles/tokens.css), so the font draws
// it in its own column; any other falls back to another font and pulls the grid out of line (glyphs.test.ts). Pure:
// no page.
import type { Random } from './chance.ts';

/** The page's monospace with its fallbacks, as --font-mono in src/styles/tokens.css: the fish's, and the light's. */
export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

/** How wide one of its characters is, a share of its size. */
export const COLUMN = 0.6;

/** How far a character's baseline lies under the middle of its box, in em: the mono font holds 1.025 em over it and
 * 0.275 em under it. Known, not measured: the box's measures on a canvas (`fontBoundingBoxAscent`) come after the
 * oldest Firefox the site runs in (docs/architecture.md). */
export const MONO_BASELINE = 0.375;

export const GLYPHS = {
    /** Round things, smallest first: a bubble grows through them. */
    round: '.·°ºo•O0@',
    /** Round heads: a flower's, a coral's polyp. */
    head: '°ºo•O0@',
    /** Small round things: an anemone's bead, eyes open, a near speck of snow. */
    bead: '·°ºo•',
    /** Grains and pebbles, in characters. */
    grain: '.·°ºo•',
    /** A shell in one character. */
    shell: '@º',
    /** An anemone's core. */
    core: '@O0*',
    /** Points and stars: a coral's polyp, a starfish, a flower now and then. */
    star: '*+×x¤',
    /** Letters: now and then a flower's head. */
    letter: 'abcdefghijklmnopqrstuvwxyz',
    /** Crumbs of food: none round, so none passes for a bubble. */
    crumb: ",:;'`",
    /** Specks: a bud, a grain, snow. */
    speck: ".·,:'`°",
    /** A shred of weed a current carries along. */
    shred: `~,'()¬`,
    /** A stem's line, plain or broken. */
    stem: '│╎┆┊¦',
    /** A coral fan's lattice. */
    lattice: '·:.░',
    /** A worm's plume, out. */
    plume: 'Y¥*+×v',
    /** Eyes shut, as they blink. */
    blink: '-_~¬',
    /** The water's surface. */
    wave: '~-_.',
    /** The night's stars, faint and bright, and the dots of a constellation's lines: each in the middle of its place.
     * */
    starpoint: '·',
    starhead: '*+•×',
    starline: '·•',
    /** The plankton that glows. */
    spark: '·•°*+×',
    /** Flakes of snow. */
    flake: '*+×·°',
    /** An ice floe's top. */
    ice: '=-─═',
    /** What a stalk of kelp winds with, its two turns: parentheses, braces or brackets. */
    turns: ['()', '{}', '[]'],
    /** The crown of the owner's fish (src/tank/draw/king/crown.ts): its side points, a pair, each opening upward; what
     * stands between them, a point or a jewel; its band. */
    crownSides: ['\\/', 'vv', 'VV', 'ww', 'WW', 'YY'],
    crownPoint: 'vVwWY^',
    crownJewel: '*°+',
    crownBand: '─═'
} as const;

/** One character of a family. */
export function glyph(random: Random, family: string): string {
    const chars = Array.from(family);
    return chars[Math.floor(random() * chars.length)]!;
}

/** Characters from a family, `count` of them, each drawn on its own. */
export function glyphs(random: Random, family: string, count: number): string {
    return Array.from({ length: count }, () => glyph(random, family)).join('');
}
