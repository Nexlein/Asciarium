// The characters the decor draws (glyphs.ts): each in the mono font's Latin or box-drawing files, read from the font
// files' own character maps, so the font draws it in its column. A character missing from them falls back to another
// font, of another width, and pulls the grid out of line.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { seeded } from './chance.ts';
import { ASCII_ONLY } from './mix.ts';
import { composeSeabed } from '../seabed/compose.ts';
import { GRID } from '../seabed/grid.ts';
import type { Sprite } from '../seabed/grid.ts';
import { GLYPHS, glyph, glyphs } from './glyphs.ts';

/** A WOFF file's character map: its cmap table, unpacked. */
function cmapOf(woff: Buffer): Buffer {
    for (let table = 0; table < woff.readUInt16BE(12); table++) {
        const entry = 44 + table * 20;
        if (woff.toString('latin1', entry, entry + 4) !== 'cmap') continue;
        const offset = woff.readUInt32BE(entry + 4);
        const packed = woff.readUInt32BE(entry + 8);
        const cmap = woff.subarray(offset, offset + packed);
        return packed < woff.readUInt32BE(entry + 12) ? inflateSync(cmap) : cmap;
    }
    throw new Error('No cmap table');
}

/** The code points a character map gives a glyph, from its format 4 subtables: the font's are all in the BMP. */
function mapped(cmap: Buffer): Set<number> {
    const points = new Set<number>();
    for (let sub = 0; sub < cmap.readUInt16BE(2); sub++) {
        const at = cmap.readUInt32BE(8 + sub * 8);
        if (cmap.readUInt16BE(at) !== 4) continue;
        // Four arrays of segments, two bytes each: their ends, a pad, their starts, deltas and glyph-array offsets
        const size = cmap.readUInt16BE(at + 6);
        const ends = at + 14;
        const [starts, deltas, offsets] = [1, 2, 3].map((n) => ends + n * size + 2) as [number, number, number];
        for (let s = 0; s < size; s += 2) {
            const start = cmap.readUInt16BE(starts + s);
            const offset = cmap.readUInt16BE(offsets + s);
            for (let code = start; code <= cmap.readUInt16BE(ends + s) && code < 0xffff; code++) {
                const index = offset ? cmap.readUInt16BE(offsets + s + offset + 2 * (code - start)) : code;
                if (index && (index + cmap.readInt16BE(deltas + s)) & 0xffff) points.add(code);
            }
        }
    }
    return points;
}

/** The code points the page's mono font files hold: the Latin and box-drawing ones (src/styles/tokens.css). */
const FONT = new Set<number>();
for (const subset of ['latin', 'symbols2']) {
    const file = `../../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-${subset}-400-normal.woff`;
    for (const point of mapped(cmapOf(readFileSync(new URL(file, import.meta.url))))) FONT.add(point);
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
        // In the files' ranges, yet no glyph of the font's own: another font would draw it
        expect(outside('‼‰')).toEqual(['‼', '‰']);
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
