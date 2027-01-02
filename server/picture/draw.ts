// The picture of a fish, for the networks and messages that show a link to it
// ([ADR 0079](../../docs/adr/0079-a-picture-for-each-fish-s-link.md)): in Midnight, the fish big in the middle of the
// tank's water, the site's name above it, its own name, its number and the day it came below, and bubbles either side,
// drawn from ranges by its number. As the picture a visitor downloads (src/tank/picture/postcard.ts), but with no
// browser: characters are stamped from the sheets (sheets.ts) on a copy of the water.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Fish } from '../../shared/fish.ts';
import { drawFish, fishSegments } from '../../shared/fish.ts';
import { isOwners, ownersTag } from '../../shared/owner.ts';
import type { Lang } from '../../src/core/lang.ts';
import { BUBBLE_INK, bubbles, FISH_GLOW, TAG as CARD_TAG } from '../../src/tank/picture/postcard.ts';
import { MONO_BASELINE } from '../../src/tank/world/glyphs.ts';
import { hueColour } from '../../src/tank/colours/chroma.ts';
import { numberText, sinceText } from '../../src/tank/words.ts';
import { seeded } from '../../src/tank/world/chance.ts';
import { ASCII_ONLY } from '../../src/tank/world/mix.ts';
import type { Pixels } from './png.ts';
import { readPng, writePng } from './png.ts';
import type { Sheet } from './sheets.ts';
import { FISH_MIDDLE, FOLDER, LETTERS, PARTS, WATERS } from './sheets.ts';

type Rgb = readonly [red: number, green: number, blue: number];

/** Midnight's colours (src/styles/tokens.css), as sRGB: the ink, the quiet ink on the water, the owner's gold and the
 * ink on it; and the lightness and the most chroma of a fish's hue. tests/tokens.test.ts holds them to the page's. */
export const MIDNIGHT = {
    ink: [230, 234, 240],
    onWater: [195, 199, 205],
    gold: [243, 186, 37],
    goldInk: [27, 20, 5],
    fish: { lightness: 0.74, vivid: 0.17 }
} as const;

/** The middle of each line of words, from the top, and its characters' size: the name's as the sheet has them. */
const NAME = { middle: 446, size: LETTERS.size } as const;
const SINCE = { middle: 505, size: 25 } as const;

/** The owner's tag, a pill beside the number: as the downloaded picture's, its text half the sheet's size. */
const TAG = { ...CARD_TAG, size: 25, height: 40 } as const;

/** A fish's glow: how far each pass of its blur reaches, in pixels, and the rows it is worked out on, from the top. */
const GLOW = { reach: 18, passes: 3, top: FISH_MIDDLE - 160, height: 320 } as const;

/** Each file read once in an instance's life, for all the pictures asked meanwhile; one that failed is read again. */
const files = new Map<string, Promise<Pixels>>();
function load(file: string): Promise<Pixels> {
    const kept = files.get(file);
    if (kept) return kept;
    const reading = readFile(resolve(FOLDER, file)).then(readPng);
    files.set(file, reading);
    reading.catch(() => files.delete(file));
    return reading;
}

/** A sheet with its pixels. */
type Letters = Sheet & { pixels: Pixels };
const loadSheet = async (sheet: Sheet): Promise<Letters> => ({ ...sheet, pixels: await load(sheet.file) });

/** Characters side by side: where they start, from the left, and the middle of their line, from the top. */
interface Line {
    text: string;
    left: number;
    middle: number;
    size: number;
}

/** How wide a text is at a size: every character of a mono font is as wide. */
const widthOf = (text: string, size: number) => (Array.from(text).length * size * LETTERS.cell.width) / LETTERS.size;

/** Gives each pixel a line's characters cover, and how much of it, from 0 to 1: the mean of the sheet's pixels that
 * fall in it, so a size is the sheet's or smaller. A character the sheet lacks leaves its place empty. */
function eachPixel(
    { characters, cell, size: drawn, pixels }: Letters,
    { text, left, middle, size }: Line,
    give: (x: number, y: number, cover: number) => void
): void {
    const scale = drawn / size;
    const top = Math.round(middle - cell.height / scale / 2);
    for (const [at, character] of Array.from(text).entries()) {
        const column = characters.indexOf(character) * cell.width;
        if (column < 0) continue;
        const start = Math.round(left + (at * cell.width) / scale);
        for (let y = 0; y < Math.floor(cell.height / scale); y += 1)
            for (let x = 0; x < Math.floor(cell.width / scale); x += 1) {
                let [sum, count] = [0, 0];
                for (let row = Math.floor(y * scale); row < Math.floor((y + 1) * scale); row += 1)
                    for (let from = Math.floor(x * scale); from < Math.floor((x + 1) * scale); from += 1) {
                        sum += pixels.data[row * pixels.width + column + from] ?? 0;
                        count += 1;
                    }
                if (sum > 0) give(start + x, top + y, sum / count / 255);
            }
    }
}

/** Lays a colour over a pixel of the picture, as much of it as `share`, from 0 to 1. A plain loop: it runs for every
 * pixel of a glow, where `entries()` adds a quarter to a picture's time. */
function lay({ width, data }: Pixels, x: number, y: number, colour: Rgb, share: number): void {
    const pixel = (y * width + x) * 3;
    for (let channel = 0; channel < colour.length; channel += 1) {
        const under = data[pixel + channel] ?? 0;
        data[pixel + channel] = Math.round(under + ((colour[channel] ?? 0) - under) * share);
    }
}

const write = (picture: Pixels, letters: Letters, line: Line, colour: Rgb, share = 1) =>
    eachPixel(letters, line, (x, y, cover) => lay(picture, x, y, colour, cover * share));

/** A mask's rows, each value the mean of those `reach` around it, turned into columns: twice, and it is blurred both
 * ways. */
function blurred(mask: Float32Array, width: number, reach: number): Float32Array {
    const height = mask.length / width;
    const turned = new Float32Array(mask.length);
    for (let y = 0; y < height; y += 1) {
        let sum = 0;
        for (let x = -reach; x < width; x += 1) {
            sum += x + reach < width ? (mask[y * width + x + reach] ?? 0) : 0;
            sum -= x > reach ? (mask[y * width + x - reach - 1] ?? 0) : 0;
            if (x >= 0) turned[x * height + y] = sum / (2 * reach + 1);
        }
    }
    return turned;
}

const colourOf = (colour: Fish['colours']['body']): Rgb =>
    colour === 'ink' ? MIDNIGHT.ink : hueColour(MIDNIGHT.fish.lightness, MIDNIGHT.fish.vivid, colour);

/** The fish in the middle, on the glow of its body's colour. */
function paintFish(picture: Pixels, parts: Letters, fish: Fish): void {
    const { size } = parts;
    const text = drawFish(fish);
    const line = { left: (picture.width - widthOf(text, size)) / 2, middle: FISH_MIDDLE, size };

    let mask: Float32Array = new Float32Array(picture.width * GLOW.height);
    eachPixel(parts, { ...line, text }, (x, y, cover) => (mask[(y - GLOW.top) * picture.width + x] = cover));
    for (let pass = 0; pass < GLOW.passes; pass += 1)
        mask = blurred(blurred(mask, picture.width, GLOW.reach), GLOW.height, GLOW.reach);
    const [glow, share] = [colourOf(fish.colours.body), FISH_GLOW / 100];
    mask.forEach((cover, at) => {
        if (cover > 0) lay(picture, at % picture.width, GLOW.top + Math.floor(at / picture.width), glow, cover * share);
    });

    for (const { text: own, colour } of fishSegments(fish)) {
        write(picture, parts, { ...line, text: own }, colourOf(colour));
        line.left += widthOf(own, size);
    }
}

/** A gold pill with the owner's tag in it. */
function paintTag(picture: Pixels, letters: Letters, tag: string, left: number): void {
    const { height, padding, size } = TAG;
    const [width, radius] = [widthOf(tag, size) + 2 * padding, height / 2];
    for (let y = 0; y < height; y += 1)
        for (let x = 0; x < width; x += 1) {
            // How far this pixel is from the line its round ends turn about
            const [middle, down] = [x + 0.5, y + 0.5 - radius];
            const along = Math.max(radius - middle, middle - (width - radius), 0);
            const cover = Math.min(1, Math.max(0, radius + 0.5 - Math.hypot(along, down)));
            lay(picture, Math.round(left) + x, NAME.middle - radius + y, MIDNIGHT.gold, cover);
        }
    write(picture, letters, { text: tag, left: left + padding, middle: NAME.middle, size }, MIDNIGHT.goldInk);
}

/** Its name, its number and the owner's tag, together in the middle; the day it came under them. */
function paintWords(picture: Pixels, letters: Letters, fish: Fish, lang: Lang): void {
    const [name, number, since] = [
        `${fish.name} `,
        numberText(fish.number, lang),
        sinceText(fish.createdAt, lang, 'UTC')
    ];
    const [tag] = ownersTag(fish);
    const tagged = tag === undefined ? 0 : TAG.gap + widthOf(tag, TAG.size) + 2 * TAG.padding;
    const [nameWidth, numberWidth] = [widthOf(name, NAME.size), widthOf(number, NAME.size)];
    const left = Math.round((picture.width - nameWidth - numberWidth - tagged) / 2);
    write(picture, letters, { ...NAME, text: name, left }, MIDNIGHT.ink);
    write(picture, letters, { ...NAME, text: number, left: left + nameWidth }, MIDNIGHT.onWater);
    if (tag !== undefined) paintTag(picture, letters, tag, left + nameWidth + numberWidth + TAG.gap);
    const centred = (picture.width - widthOf(since, SINCE.size)) / 2;
    write(picture, letters, { ...SINCE, text: since, left: centred }, MIDNIGHT.onWater);
}

/** The picture of this fish, as a PNG, its words in this language: the same on every call. */
export async function drawPicture(fish: Fish, lang: Lang): Promise<Buffer<ArrayBuffer>> {
    const [water, letters, parts] = await Promise.all([
        load(isOwners(fish) ? WATERS.owner : WATERS.water),
        loadSheet(LETTERS),
        loadSheet(PARTS)
    ]);
    const picture = { ...water, data: water.data.slice() };
    for (const { glyph, x, y, size } of bubbles(seeded(fish.number), ASCII_ONLY)) {
        const line = { text: glyph, left: x - widthOf(glyph, size) / 2, middle: y - MONO_BASELINE * size, size };
        write(picture, letters, line, MIDNIGHT.ink, BUBBLE_INK / 100);
    }
    // The owner's is in its water already
    if (!isOwners(fish)) paintFish(picture, parts, fish);
    paintWords(picture, letters, fish, lang);
    return writePng(picture);
}
