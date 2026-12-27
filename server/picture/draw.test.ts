// The picture of a fish as the server draws it: its sheets hold every character it may need, and it is the same on
// every call, so the docs' two examples are held to the pixel. Opened by each browser: e2e/api.spec.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawFish } from '../../shared/fish.ts';
import { checkName, NAME_MAX } from '../../shared/name.ts';
import { OWNER_TAG } from '../../shared/owner.ts';
import { LANGS } from '../../src/core/lang.ts';
import { OG_SIZE } from '../../src/core/share-image.ts';
import { bubbles } from '../../src/tank/card/postcard.ts';
import { hueColour } from '../../src/tank/draw/chroma.ts';
import { numberText, sinceText } from '../../src/tank/words.ts';
import { seeded } from '../../src/tank/world/chance.ts';
import { ASCII_ONLY } from '../../src/tank/world/mix.ts';
import { EXAMPLE, numbered, OWNERS } from '../../tests/fixtures.ts';
import { drawPicture } from './draw.ts';
import { readPng } from './png.ts';
import type { Sheet } from './sheets.ts';
import { LETTERS, PARTS, WATERS } from './sheets.ts';

const file = (path: string) => readPng(readFileSync(new URL(path, import.meta.url)));

/** Every character a name may hold: past these, no letter folds to ASCII but one NFKC writes as one of them. */
const named = Array.from({ length: 0x3000 }, (_, code) => `a${String.fromCodePoint(code)}a`).flatMap((raw) => {
    const checked = checkName(raw);
    return checked.ok ? Array.from(checked.name) : [];
});

describe('the sheets', () => {
    it.each([LETTERS, PARTS])('$file has a cell for each of its characters', ({ file: name, characters, cell }) => {
        const { width, height, channels } = file(name);
        expect([width, height, channels]).toEqual([cell.width * characters.length, cell.height, 1]);
        expect(new Set(characters).size).toBe(characters.length);
    });

    it('have every character of a name, of the words in each language, of a bubble, each drawn', () => {
        const months = Array.from({ length: 12 }, (_, month) => [
            sinceText(new Date(Date.UTC(2026, month, 1, 12)).toISOString(), 'en'),
            sinceText(new Date(Date.UTC(2026, month, 1, 12)).toISOString(), 'fr')
        ]).flat();
        const numbers = LANGS.map((lang) => numberText(1_234_567_890, lang));
        const round = Array.from({ length: 50 }, (_, seed) => bubbles(seeded(seed), ASCII_ONLY)).flat();
        const words = [...months, ...numbers, ...round.map(({ glyph }) => glyph), OWNER_TAG].join('');
        const needed = new Set([...named, ...Array.from(words)]);
        expect(needed.size).toBeGreaterThan(500);
        const missing = [...needed].filter((character) => !/\s/.test(character) && !isDrawn(LETTERS, character));
        expect(missing).toEqual([]);
        // A size larger than the sheet's would leave holes
        expect(Math.max(...round.map(({ size }) => size))).toBeLessThan(LETTERS.size);
    });

    it('have every part of a fish, each drawn', () => {
        expect(PARTS.characters.filter((character) => !isDrawn(PARTS, character))).toEqual([]);
        for (const fish of [EXAMPLE, numbered(3)])
            for (const character of drawFish(fish)) expect(PARTS.characters).toContain(character);
    });
});

/** Whether a character has a cell, and something in it. */
function isDrawn({ file: name, characters, cell }: Sheet, character: string): boolean {
    const at = characters.indexOf(character);
    const { width, data } = sheets[name] ?? (sheets[name] = file(name));
    return (
        at >= 0 &&
        Array.from({ length: cell.height }, (_, y) => y * width + at * cell.width).some((start) =>
            data.subarray(start, start + cell.width).some((cover) => cover > 200)
        )
    );
}
const sheets: Record<string, ReturnType<typeof file>> = {};

/** How many pixels of the example's picture have exactly this colour, once its body has this hue. */
async function covered(hue: number, [red, green, blue]: readonly number[]): Promise<number> {
    const { data } = readPng(await drawPicture({ ...EXAMPLE, colours: { ...EXAMPLE.colours, body: hue } }, 'en'));
    let found = 0;
    for (let at = 0; at < data.length; at += 3)
        if (data[at] === red && data[at + 1] === green && data[at + 2] === blue) found += 1;
    return found;
}

/** The left of the picture of the fish with this number, where only bubbles are. */
async function leftBand(number: number): Promise<string> {
    const { width, height, data } = readPng(await drawPicture({ ...EXAMPLE, number }, 'en'));
    return Array.from({ length: height }, (_, y) => data.slice(y * width * 3, (y * width + 200) * 3)).join();
}

describe("a fish's picture", () => {
    it.each([
        ['fish-link', EXAMPLE, 'en'],
        ['fish-link-owner', OWNERS, 'fr']
    ] as const)('is the one the docs show (%s.png): npm run media:fish draws it again', async (name, fish, lang) => {
        const picture = readPng(await drawPicture(fish, lang));
        expect([picture.width, picture.height]).toEqual([OG_SIZE.width, OG_SIZE.height]);
        expect(Buffer.compare(picture.data, file(`../../docs/media/${name}.png`).data)).toBe(0);
    });

    it("is drawn in the fish's colours, and leaves the water it is drawn on as it was", async () => {
        const violet = hueColour(0.74, 0.17, 290);
        expect(await covered(290, violet)).toBeGreaterThan(5000);
        expect(await covered(120, violet)).toBe(0);
    });

    it('has bubbles of its own number', async () => {
        const [one, other] = await Promise.all([leftBand(1), leftBand(2)]);
        expect(one).not.toBe(other);
        expect(await leftBand(1)).toBe(one);
    });

    it('takes the longest name, and one with a character no sheet has', async () => {
        const name = 'W'.repeat(NAME_MAX);
        for (const fish of [
            { ...EXAMPLE, name, number: 9_999_999_999, size: 4 as const },
            { ...OWNERS, name },
            { ...EXAMPLE, name: 'a\u4e00b' }
        ])
            expect(readPng(await drawPicture(fish, 'fr')).data).toHaveLength(OG_SIZE.width * OG_SIZE.height * 3);
    });

    it('is drawn on waters of its size', () => {
        for (const name of Object.values(WATERS)) {
            const { width, height, channels } = file(name);
            expect([width, height, channels], name).toEqual([OG_SIZE.width, OG_SIZE.height, 3]);
        }
    });
});
