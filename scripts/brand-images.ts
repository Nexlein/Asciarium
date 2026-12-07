// The share preview of the home, one per language (public/og-image.png and og-image-fr.png, 1200x630, what LinkedIn
// and X show), and the icon a phone keeps on its home screen (public/apple-touch-icon.png, 180x180, the site's icon on
// Midnight's water). The preview is the real page, built and held still in Midnight, with 24 fish of random parts; the
// row with the count and the list's button is left out, as a number in a picture would soon be wrong. These files are
// committed outputs, drawn again by hand when the look changes.
// Usage: npm run media:brand   (builds first; Node runs this TypeScript file as it is)
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { LANGS, localizedPath } from '../src/core/lang.ts';
import type { Fish } from '../shared/fish.ts';
import { BODIES, EYES, SIZES, TAILS } from '../shared/fish.ts';
import { seeded } from '../src/tank/sim.ts';
import { THEME_COLORS } from '../src/ui/themes.ts';
import { OG_SIZE, ogImage } from '../vite-plugins/pages.ts';

const PORT = 4190;
/** The same fish each time, so a picture changes only when the page does. */
const random = seeded(2026);
const pick = <T>(list: readonly [T, ...T[]]): T => list[Math.floor(random() * list.length)] ?? list[0];
/** A part's colour: a hue, now and then the text colour. */
const colour = () => (random() < 0.15 ? 'ink' : Math.floor(random() * 360));
const FISH: Fish[] = Array.from({ length: 24 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    number: 23 - i,
    name: `Fish ${23 - i}`,
    tail: pick(TAILS),
    body: pick(BODIES),
    eye: pick(EYES),
    size: pick(SIZES),
    colours: { tail: colour(), body: colour(), eye: colour() },
    createdAt: '2026-12-01T09:00:00.000Z'
}));

const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { detached: true });
const browser = await chromium.launch();
try {
    await new Promise((ready, fail) => {
        preview.stdout.on('data', (data) => String(data).includes(String(PORT)) && ready(0));
        preview.on('exit', (code) => fail(new Error(`vite preview stopped (code ${code}): is port ${PORT} taken?`)));
    });
    for (const lang of LANGS) {
        // The CSP set aside, for the one style that hides the count's row
        const context = await browser.newContext({
            viewport: OG_SIZE,
            colorScheme: 'dark',
            reducedMotion: 'reduce',
            bypassCSP: true
        });
        // The tank's seed, drawn from Math.random, fixed: the fish start where they started last time
        await context.addInitScript(() => {
            Math.random = () => 0.5;
        });
        const page = await context.newPage();
        await page.route('**/api/fish', (route) => route.fulfill({ json: { fish: FISH } }));
        await page.route('**/api/me', (route) => route.fulfill({ json: { status: 'none' } }));
        await page.goto(`http://localhost:${PORT}${localizedPath('/', lang)}`);
        await page
            .locator('.tank .fish')
            .nth(FISH.length - 1)
            .waitFor({ state: 'attached' });
        await page.addStyleTag({ content: '.intro-fish { visibility: hidden; }' });
        // Node's types know no document: the page is asked in words
        await page.waitForFunction("document.fonts.status === 'loaded'");
        const path = `public/${ogImage(lang)}`;
        await page.screenshot({ path });
        console.log(`media: ${path}`);
        await context.close();
    }
    const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
    const svg = readFileSync('public/favicon.svg').toString('base64');
    await icon.setContent(
        `<body style="margin:0;background:${THEME_COLORS.midnight}"><img src="data:image/svg+xml;base64,${svg}" width="180" height="180" style="display:block"></body>`
    );
    await icon.screenshot({ path: 'public/apple-touch-icon.png' });
    console.log('media: public/apple-touch-icon.png');
} finally {
    await browser.close();
    // The preview's whole process group, while it still runs
    if (preview.pid && preview.exitCode === null) process.kill(-preview.pid);
}
