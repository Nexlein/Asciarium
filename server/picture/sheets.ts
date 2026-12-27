// What the picture of a fish is made from ([ADR 0079](../../docs/adr/0079-a-picture-for-each-fish-s-link.md)): the
// characters of the page's mono font, in two sheets of grey, each character in its own cell, and two waters to draw on.
// `npm run media:fish` draws these files in a browser (scripts/fish-picture.ts); draw.ts reads them, so that the server
// needs no browser and no font.
import { COLOURED, MOUTH, SHAPES } from '../../shared/fish.ts';

/** Where the files are, from the repository's root: vercel.json puts them beside the function (`includeFiles`). */
export const FOLDER = 'server/picture';

/** The middle of the fish, from the top: lower than on the picture a visitor downloads, under the site's name, which
 * the owner's crown would reach. */
export const FISH_MIDDLE = 290;

/** Characters drawn at one size: one row of cells, in this order, their coverage from 0 to 255. */
export interface Sheet {
    file: string;
    characters: readonly string[];
    /** The font's size, and a cell's: the mono font's 0.6 em across, and as tall as its highest and its lowest need. */
    size: number;
    cell: { width: number; height: number };
}

const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, at) => String.fromCodePoint(from + at));

/** Every character a name may hold (shared/name.ts), and those of the words, the bubbles and the tag. */
export const LETTERS: Sheet = {
    file: 'letters.png',
    characters: [...range(0x20, 0x17e), ...range(0x1a0, 0x233), ...range(0x1e00, 0x1ef9)],
    size: 50,
    cell: { width: 30, height: 80 }
};

/** Every character of a fish. */
export const PARTS: Sheet = {
    file: 'parts.png',
    characters: [...new Set([...COLOURED.flatMap((part) => SHAPES[part]), MOUTH].join(''))],
    size: 140,
    cell: { width: 84, height: 182 }
};

/** The water, with the site's name over it and its address in the corner; the same with the owner's fish in it. */
export const WATERS = { water: 'water.png', owner: 'owner.png' } as const;
