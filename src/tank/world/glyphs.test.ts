// The characters the decor draws (glyphs.ts): each in the mono font's Latin or box-drawing files, by the ranges of
// their style sheets, so the font draws it in its column. A character missing from them falls back to another
// font, of another width, and pulls the grid out of line.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import { ASCII_ONLY } from './mix.ts';
import { composeSeabed } from '../seabed/compose.ts';
import { GRID } from '../seabed/grid.ts';
import type { Sprite } from '../seabed/grid.ts';
import { GLYPHS, glyph, glyphs } from './glyphs.ts';

/** The code points the page's mono font files hold, the Latin and box-drawing ones (src/styles/tokens.css): the ranges
 * their style sheets give the browser, which list each file's own characters. */
const FONT = new Set<number>();
for (const subset of ['latin', 'symbols2']) {
    const sheet = `../../../node_modules/@fontsource/ibm-plex-mono/${subset}-400.css`;
    const css = readFileSync(new URL(sheet, import.meta.url), 'utf8');
    for (const [, first, last = first] of css.matchAll(/U\+([\dA-F]+)(?:-([\dA-F]+))?/g))
        for (let point = Number.parseInt(first!, 16); point <= Number.parseInt(last!, 16); point++) FONT.add(point);
}

/** The characters of a text the font does not draw. */
const outside = (text: string) => Array.from(new Set(text)).filter((ch) => !FONT.has(ch.codePointAt(0)!));

const charsOf = (sprites: Sprite[]) =>
    sprites
        .flat(2)
        .map(({ ch }) => ch)
        .join('');

describe('the mono font', () => {
    it('is read whole: what it holds and lacks', () => {
        expect(outside('~@│╭░¤')).toEqual([]);
        // Lacking in both files: ranges wider than the files, as Fontsource 5 gave, would take them in
        expect(outside('‼‰⎺')).toEqual(['‼', '‰', '⎺']);
    });
});

describe('GLYPHS', () => {
    it('holds only characters the mono font draws', () => {
        expect(outside(Object.values(GLYPHS).flat().join(''))).toEqual([]);
    });

    it('draws every floor in characters the mono font draws, on both screens', () => {
        for (let seed = 1; seed <= 60; seed++)
            for (const screen of ['wide', 'phone'] as const) {
                const seabed = composeSeabed(
                    screen === 'wide' ? 213 : 66,
                    screen,
                    seeded(seed),
                    GRID.narrowest,
                    ASCII_ONLY
                );
                const living = [
                    ...seabed.grass.flatMap((tuft) => ('sprite' in tuft ? [tuft.sprite] : [])),
                    ...seabed.corals.flatMap((coral) => ('sprite' in coral ? [coral.sprite] : [])),
                    ...seabed.blooms.flatMap((bloom) => ('open' in bloom ? [bloom.open, bloom.shut] : []))
                ];
                const words = [
                    ...seabed.kelp.flatMap((stalk) => ('turns' in stalk ? [stalk.turns] : [])),
                    ...seabed.plumes.flatMap((plume) => ('ch' in plume ? [plume.ch] : [])),
                    ...seabed.eyes.flatMap(({ open, shut }) => [open, shut]),
                    ...seabed.anemones.flatMap(({ shape }) => [shape.bead, shape.core])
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
