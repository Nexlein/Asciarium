// The share preview of the home, one per language (public/og-image.png and og-image-fr.png, 1200x630, what LinkedIn
// and X show), and the icon a phone keeps on its home screen (public/apple-touch-icon.png, 180x180, the site's icon on
// Midnight's water). The preview is the real page, built and held still in Midnight as the visual tests hold it
// (e2e/picture.ts), with 24 fish of random parts; the row with the count and the list's button is left out, as a number
// in a picture would soon be wrong. These files are committed outputs, drawn again by hand when the look changes.
// Usage: npm run media:brand   (builds first; Node runs this TypeScript file as it is)
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { answer } from '../e2e/answers.ts';
import { settle, untilDrawn, varied } from '../e2e/picture.ts';
import { LANGS, localizedPath } from '../src/core/lang.ts';
import type { Theme } from '../src/ui/themes.ts';
import { THEME_COLORS } from '../src/ui/themes.ts';
import { OG_SIZE, ogImage } from '../vite-plugins/pages.ts';

const PORT = 4190;
const FISH = varied(24);

const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { detached: true });
const browser = await chromium.launch();
try {
    await new Promise((ready, fail) => {
        preview.stdout.on('data', (data) => String(data).includes(String(PORT)) && ready(0));
        preview.on('exit', (code) => fail(new Error(`vite preview stopped (code ${code}): is port ${PORT} taken?`)));
    });
    for (const lang of LANGS) {
        // The CSP set aside, for the one style that hides the count's row
        const context = await browser.newContext({ viewport: OG_SIZE, reducedMotion: 'reduce', bypassCSP: true });
        await context.addInitScript<Theme>(settle, 'midnight');
        const page = await context.newPage();
        await answer(page, { fish: FISH });
        await page.goto(`http://localhost:${PORT}${localizedPath('/', lang)}`);
        await untilDrawn(page, FISH.length);
        await page.addStyleTag({ content: '.intro-fish { visibility: hidden; }' });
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
