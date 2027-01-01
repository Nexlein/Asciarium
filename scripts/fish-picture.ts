// What the server draws the picture of a fish from (server/picture/, docs/adr/0079-a-picture-for-each-fish-s-link.md),
// drawn in the real page, in Midnight: the characters of its mono font, each in its cell (sheets.ts); the water of the
// picture a visitor downloads, with the site's name in characters over it and its address in the corner; and the same
// with the owner's fish, as its own picture shows it. Then the docs' two examples, drawn from them as the server does.
// These files are committed outputs, drawn again when a part, the owner's fish or the water changes.
// Usage: npm run media:fish   (builds first)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { chromium } from '@playwright/test';
import { answer, answerFound } from '../e2e/answers.ts';
import { settle } from '../e2e/picture.ts';
import { KING, downloaded } from '../e2e/tank.ts';
import { drawPicture } from '../server/picture/draw.ts';
import type { Pixels } from '../server/picture/png.ts';
import { writePng } from '../server/picture/png.ts';
import type { Sheet } from '../server/picture/sheets.ts';
import { FISH_MIDDLE, FOLDER, LETTERS, PARTS, WATERS } from '../server/picture/sheets.ts';
import { SITE } from '../shared/site.ts';
import { OG_SIZE } from '../src/core/share-image.ts';
import { en } from '../src/i18n/en.ts';
import { LAYOUT } from '../src/tank/picture/postcard.ts';
import { MONO_BASELINE } from '../src/tank/world/glyphs.ts';
import { EXAMPLE, OWNERS } from '../tests/fixtures.ts';
import { servePreview } from './preview.ts';

/** The site's name over the water: its characters' size, its first line's middle and how far one line is from the
 * next, in pixels. */
const TITLE = { size: 17, top: 40, line: 20 } as const;

/** Where the owner's fish and its glow are on its picture, clear of the bubbles on each side: from the left, and how
 * wide. */
const FISH = { left: 172, width: 860 } as const;

function save(file: string, pixels: Pixels): void {
    writeFileSync(resolve(FOLDER, file), writePng(pixels, 9));
    console.log(`media: ${FOLDER}/${file}`);
}

/** A sheet's characters, white on nothing: how much of each pixel they cover. */
async function drawSheet(page: Page, { characters, size, cell }: Sheet): Promise<Pixels> {
    const [width, height] = [cell.width * characters.length, cell.height];
    const covered = await page.evaluate(
        ([text, across, tall, font, baseline]) => {
            const canvas = new OffscreenCanvas(across, tall);
            const context = canvas.getContext('2d')!;
            // The letters it lacks come from the system's own mono font, as on the page: as narrow
            context.font = `500 ${font}px "IBM Plex Mono", monospace`;
            // One cell at a time, on its own canvas: a character wider than its cell never reaches the next
            return text.map((character) => {
                context.clearRect(0, 0, across, tall);
                context.fillText(character, 0, tall / 2 + baseline * font);
                const { data } = context.getImageData(0, 0, across, tall);
                return Array.from({ length: across * tall }, (_, at) => data[at * 4 + 3] ?? 0);
            });
        },
        [[...characters], cell.width, height, size, MONO_BASELINE] as const
    );
    const data = new Uint8Array(width * height);
    for (const [at, own] of covered.entries())
        for (let y = 0; y < height; y += 1)
            data.set(own.slice(y * cell.width, (y + 1) * cell.width), y * width + at * cell.width);
    return { width, height, channels: 1, data };
}

/** The picture a visitor downloads of the fish whose card is open. */
async function pictureOf(page: Page): Promise<string> {
    await page.locator('.card .card-download').click();
    const file = await downloaded(page, () => page.locator('.card').getByText(en.tank.formats.picture).click());
    return readFileSync(await file.path()).toString('base64');
}

/** The water of a downloaded picture, its left edge all along: no bubble reaches it. Over it the owner's fish, if its
 * picture without water nor words is given, as low as every fish here; the site's name, and its address in the
 * corner. */
async function drawWater(page: Page, picture: string, owners?: string): Promise<Pixels> {
    const { width, height } = OG_SIZE;
    const colours = await page.evaluate(
        async ({ sources, across, tall, title, fish, lower, site, inset }) => {
            const [image, king] = await Promise.all(
                sources.map(async (png) =>
                    createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
                )
            );
            if (!image) throw new Error('No picture');
            const canvas = new OffscreenCanvas(across, tall);
            const context = canvas.getContext('2d')!;
            context.drawImage(image, 0, 0, 1, image.height, 0, 0, across, tall);
            if (king) {
                const { left, width: wide } = fish;
                const scale = king.width / across;
                context.imageSmoothingQuality = 'high';
                context.drawImage(king, left * scale, 0, wide * scale, king.height, left, lower, wide, tall);
            }
            const tokens = getComputedStyle(document.documentElement);
            context.fillStyle = tokens.getPropertyValue('--ink');
            context.font = `400 ${title.size}px "IBM Plex Mono"`;
            const lines = document
                .querySelector('.intro-art')!
                .textContent.split('\n')
                .filter((line) => line.trim());
            const widest = Math.max(...lines.map((line) => context.measureText(line.trimEnd()).width));
            for (const [at, line] of lines.entries())
                context.fillText(line, (across - widest) / 2, title.top + at * title.line);
            const probe = document.body.appendChild(document.createElement('span'));
            probe.style.color = 'var(--on-water)';
            context.fillStyle = getComputedStyle(probe).color;
            probe.remove();
            context.font = `400 ${site.size}px "IBM Plex Mono"`;
            context.textAlign = 'right';
            context.fillText(site.host, across - inset, tall - inset);
            const { data } = context.getImageData(0, 0, across, tall);
            return Array.from({ length: across * tall * 3 }, (_, at) => data[Math.floor(at / 3) * 4 + (at % 3)] ?? 0);
        },
        {
            sources: owners === undefined ? [picture] : [picture, owners],
            across: width,
            tall: height,
            title: TITLE,
            fish: FISH,
            lower: FISH_MIDDLE - LAYOUT.fish.middle,
            site: { host: new URL(SITE).host, size: LAYOUT.site.size },
            inset: LAYOUT.site.inset
        }
    );
    return { width, height, channels: 3, data: Uint8Array.from(colours) };
}

const browser = await chromium.launch();
const preview = await servePreview();
try {
    // The CSP set aside, for the picture it reads back
    const context = await browser.newContext({ reducedMotion: 'reduce', bypassCSP: true });
    await context.addInitScript(settle, { theme: 'midnight' as const, draw: KING.facets.draw });
    // The water alone: the page gives a picture no decor in forced colours (src/tank/picture/scenery.ts)
    await context.addInitScript(() => {
        const asked = window.matchMedia.bind(window);
        window.matchMedia = (query) => asked(query === '(forced-colors: active)' ? 'all' : query);
    });
    const page = await context.newPage();
    await answer(page, { fish: [OWNERS] });
    await answerFound(page, [OWNERS]);
    await page.goto(`${preview.address}/fish/0`);
    // The fish in its place, facing right and straight, whatever the page draws of its picture (drawPose in
    // src/tank/picture/postcard.ts)
    await page.evaluate(() => {
        Math.random = () => 0.5;
    });
    const picture = await pictureOf(page);
    // In low poly its bones and its crown are shapes: the water alone is a rectangle, the words, which the server
    // writes, are the only characters, and the pill of its tag has the only round corners
    await page.evaluate(() => {
        for (const method of ['fillRect', 'fillText', 'roundRect'] as const)
            CanvasRenderingContext2D.prototype[method] = () => undefined;
    });
    const owners = await pictureOf(page);
    // Every file of the font, the letters no page shows too
    await page.evaluate(
        ([...texts]) => Promise.all(texts.map((text) => document.fonts.load('500 50px "IBM Plex Mono"', text))),
        [LETTERS, PARTS].map(({ characters }) => characters.join(''))
    );
    for (const sheet of [LETTERS, PARTS]) save(sheet.file, await drawSheet(page, sheet));
    save(WATERS.water, await drawWater(page, picture));
    save(WATERS.owner, await drawWater(page, picture, owners));
} finally {
    preview.stop();
    await browser.close();
}
for (const [name, fish, lang] of [
    ['fish-link', EXAMPLE, 'en'],
    ['fish-link-owner', OWNERS, 'fr']
] as const) {
    writeFileSync(`docs/media/${name}.png`, await drawPicture(fish, lang));
    console.log(`media: docs/media/${name}.png`);
}
