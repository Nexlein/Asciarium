// The picture of a fish as the server draws it: its sheets hold every character it may need, and it is the same on
// every call, so the docs' two examples are held to the pixel. Opened by each browser: e2e/api.spec.ts.
// Two pictures are compared as a whole, by `digest`: Vitest would take minutes to list every byte that differs.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import type { Fish } from '../../shared/fish.ts';
import { drawFish } from '../../shared/fish.ts';
import { checkName, NAME_MAX } from '../../shared/name.ts';
import { OWNER_TAG } from '../../shared/owner.ts';
import { LANGS } from '../../src/core/lang.ts';
import { OG_SIZE } from '../../src/core/share-image.ts';
import { bubbles } from '../../src/tank/picture/postcard.ts';
import { hueColour } from '../../src/tank/colours/chroma.ts';
import { numberText, sinceText } from '../../src/tank/words.ts';
import { seeded } from '../../src/tank/world/chance.ts';
import { ASCII_ONLY } from '../../src/tank/world/mix.ts';
import { EXAMPLE, numbered, OWNERS } from '../../tests/fixtures.ts';
import { drawPicture, MIDNIGHT } from './draw.ts';
import { readPng } from './png.ts';
import type { Sheet } from './sheets.ts';
import { LETTERS, PARTS, WATERS } from './sheets.ts';

vi.mock('node:fs/promises', { spy: true });

const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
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

    it('cut no letter: a tall one has room above it, one the font lacks is no wider than the others', () => {
        const [top, right] = [0, LETTERS.cell.width - 1];
        expect(LETTERS.characters.filter((letter) => coverOf(LETTERS, letter, (_, y) => y === top) > 0)).toEqual([]);
        for (const letter of 'ṀẆẇṃḤḌ')
            expect(
                coverOf(LETTERS, letter, (x) => x === right),
                letter
            ).toBeLessThan(40);
    });

    it('have every part of a fish, each drawn', () => {
        expect(PARTS.characters.filter((character) => !isDrawn(PARTS, character))).toEqual([]);
        for (const fish of [EXAMPLE, numbered(3)])
            for (const character of drawFish(fish)) expect(PARTS.characters).toContain(character);
    });
});

/** The most a character covers of a pixel in this part of its cell, from 0 to 255; -1 when it has no cell. */
function coverOf(
    { file: name, characters, cell }: Sheet,
    character: string,
    within: (x: number, y: number) => boolean
) {
    const at = characters.indexOf(character);
    if (at < 0) return -1;
    const { width, data } = sheets[name] ?? (sheets[name] = file(name));
    let most = 0;
    for (let y = 0; y < cell.height; y += 1)
        for (let x = 0; x < cell.width; x += 1)
            if (within(x, y)) most = Math.max(most, data[y * width + at * cell.width + x] ?? 0);
    return most;
}
const isDrawn = (sheet: Sheet, character: string) => coverOf(sheet, character, () => true) > 200;
const sheets: Record<string, ReturnType<typeof file>> = {};

/** How many pixels of the example's picture have exactly this colour, once its body has this hue. */
async function covered(hue: number, [red, green, blue]: readonly number[]): Promise<number> {
    const { data } = readPng(await drawPicture({ ...EXAMPLE, colours: { ...EXAMPLE.colours, body: hue } }, 'en'));
    let found = 0;
    for (let at = 0; at < data.length; at += 3)
        if (data[at] === red && data[at + 1] === green && data[at + 2] === blue) found += 1;
    return found;
}

/** What is drawn either side of a fish and its words, where only bubbles are. */
async function sides(fish: Fish): Promise<string> {
    const { width, height, data } = readPng(await drawPicture(fish, 'fr'));
    const rows = Array.from({ length: height }, (_, y) => data.subarray(y * width * 3, (y + 1) * width * 3));
    return digest(Buffer.concat(rows.flatMap((row) => [row.subarray(0, 200 * 3), row.subarray(-200 * 3)])));
}

describe("a fish's picture", () => {
    it.each([
        ['fish-link', EXAMPLE, 'en'],
        ['fish-link-owner', OWNERS, 'fr']
    ] as const)('is the one the docs show (%s.png): npm run media:fish draws it again', async (name, fish, lang) => {
        const picture = readPng(await drawPicture(fish, lang));
        expect([picture.width, picture.height]).toEqual([OG_SIZE.width, OG_SIZE.height]);
        expect(digest(picture.data)).toBe(digest(file(`../../docs/media/${name}.png`).data));
    });

    it('reads its files once for the pictures asked together, and again after a failure', async () => {
        vi.resetModules();
        const fresh = await import('./draw.ts');
        const read = vi.mocked(readFile).mockClear();
        read.mockRejectedValueOnce(new Error('no file'));
        await expect(fresh.drawPicture(EXAMPLE, 'en')).rejects.toThrow('no file');
        expect(read).toHaveBeenCalledTimes(3);
        await Promise.all([1, 2, 3].map((number) => fresh.drawPicture(numbered(number), 'en')));
        expect(read).toHaveBeenCalledTimes(4);
    });

    it("is drawn in the fish's colours, and leaves the water it is drawn on as it was", async () => {
        const { lightness, vivid } = MIDNIGHT.fish;
        const violet = hueColour(lightness, vivid, 290);
        expect(await covered(290, violet)).toBeGreaterThan(5000);
        expect(await covered(120, violet)).toBe(0);
    });

    it('has bubbles of its own number', async () => {
        const one = await sides({ ...EXAMPLE, number: 1 });
        expect(await sides({ ...EXAMPLE, number: 1 })).toBe(one);
        expect(await sides({ ...EXAMPLE, number: 2 })).not.toBe(one);
    });

    it('keeps the widest fish, the longest name and a long number clear of the bubbles', async () => {
        const name = 'W'.repeat(NAME_MAX);
        for (const fish of [{ ...EXAMPLE, number: 999_999, size: 4 as const }, OWNERS])
            expect(await sides({ ...fish, name })).toBe(await sides({ ...fish, name: 'W', size: 2 }));
    });

    it('leaves the place of a character no sheet has empty', async () => {
        const odd = await drawPicture({ ...EXAMPLE, name: 'a\u4e00b' }, 'en');
        expect(digest(odd)).toBe(digest(await drawPicture({ ...EXAMPLE, name: 'a b' }, 'en')));
    });

    it('says the day in UTC, wherever it is drawn', async () => {
        const days = await Promise.all(
            ['00:01', '23:59'].map((time) => drawPicture({ ...EXAMPLE, createdAt: `2026-12-06T${time}:00.000Z` }, 'en'))
        );
        expect(new Set(days.map(digest)).size).toBe(1);
    });

    it('is drawn on waters of its size', () => {
        for (const name of Object.values(WATERS)) {
            const { width, height, channels } = file(name);
            expect([width, height, channels], name).toEqual([OG_SIZE.width, OG_SIZE.height, 3]);
        }
    });
});
