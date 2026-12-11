// The characters the decor draws (glyphs.ts): each in the mono font's Latin or box-drawing files, read from the
// font package's own list of ranges, so the font draws it in its column. A character outside them falls back to
// another font, of another width, and pulls the grid out of line.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seeded } from './sim.ts';
import { composeSeabed } from './seabed/compose.ts';
import type { Sprite } from './seabed/grid.ts';
import { GLYPHS, glyph, glyphs } from './glyphs.ts';

/** The code points the page's mono font files hold: the Latin and box-drawing ones (src/styles/tokens.css). */
const FONT: [number, number][] = (() => {
    const subsets = JSON.parse(
        readFileSync(new URL('../../node_modules/@fontsource/ibm-plex-mono/unicode.json', import.meta.url), 'utf8')
    ) as Record<string, string>;
    return [subsets.latin!, subsets.symbols2!]
        .join(',')
        .split(',')
        .map((range) => {
            const [from, to = from] = range.replace('U+', '').split('-');
            return [parseInt(from!, 16), parseInt(to!, 16)];
        });
})();

/** The characters of a text the font does not draw. */
const outside = (text: string) =>
    Array.from(new Set(text)).filter(
        (ch) => !FONT.some(([from, to]) => ch.codePointAt(0)! >= from && ch.codePointAt(0)! <= to)
    );

const charsOf = (sprites: Sprite[]) =>
    sprites
        .flat(2)
        .map(({ ch }) => ch)
        .join('');

describe('GLYPHS', () => {
    it('holds only characters the mono font draws', () => {
        expect(outside(Object.values(GLYPHS).flat().join(''))).toEqual([]);
    });

    it('draws every floor in characters the mono font draws, on both screens', () => {
        for (let seed = 1; seed <= 60; seed++)
            for (const screen of ['wide', 'phone'] as const) {
                const seabed = composeSeabed(screen === 'wide' ? 213 : 66, screen, seeded(seed));
                const living = [
                    ...seabed.grass.map(({ sprite }) => sprite),
                    ...seabed.corals.map(({ sprite }) => sprite),
                    ...seabed.blooms.flatMap(({ open, shut }) => [open, shut])
                ];
                const words = [
                    ...seabed.kelp.map(({ turns }) => turns),
                    ...seabed.plumes.map(({ ch }) => ch),
                    ...seabed.eyes.flatMap(({ open, shut }) => [open, shut])
                ].join('');
                expect(outside(charsOf([seabed.grid, seabed.sediment, ...living]) + words), `seed ${seed}`).toEqual([]);
            }
    });
});

describe('glyph', () => {
    it('draws any character of its family, one at a time or several', () => {
        const random = seeded(3);
        const drawn = new Set(Array.from({ length: 200 }, () => glyph(random, GLYPHS.round)));
        expect([...drawn].toSorted()).toEqual(Array.from(GLYPHS.round).toSorted());
        expect(Array.from(glyphs(random, GLYPHS.star, 5)).every((ch) => GLYPHS.star.includes(ch))).toBe(true);
    });
});
