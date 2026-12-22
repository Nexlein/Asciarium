// The share preview of the home, one per language (public/og-image.png and og-image-fr.png, 1200x630, what LinkedIn
// and X show), the icon a phone keeps on its home screen (public/apple-touch-icon.png, 180x180, the site's icon on
// Midnight's water) and the PNG favicon for Safari before 26, which takes no SVG icon (public/favicon.png, 48x48, the
// same drawing, transparent). The preview is the real page, built and held still in Midnight, as the visual tests
// hold it (e2e/picture.ts), with 24 fish of random parts; the row with the count and the list's button is left out, as
// a number in a picture would soon be wrong, and the first visit's hint, which nobody can follow there. These files are
// committed outputs, redrawn by hand when the look changes.
// Usage: npm run media:brand   (builds first; Node runs this TypeScript file as it is)
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import { answer } from '../e2e/answers.ts';
import { settle, untilDrawn, varied } from '../e2e/picture.ts';
import { LANGS, localizedPath } from '../src/core/lang.ts';
import type { Theme } from '../src/ui/themes.ts';
import { THEME_COLORS } from '../src/ui/themes.ts';
import { OG_SIZE, ogImage } from '../vite-plugins/pages.ts';

const PORT = 4190;
const FISH = varied(24);

// Node runs Vite's own script: no npx, no process group, so the same on Windows. The browser starts first: a child
// outlives its parent, so nothing may fail between the preview's start and the try that stops it
const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin', 'vite.js');
const browser = await chromium.launch();
const preview = spawn(process.execPath, [vite, 'preview', '--port', String(PORT), '--strictPort']);
try {
    await new Promise((ready, fail) => {
        preview.stdout.on('data', (data) => String(data).includes(String(PORT)) && ready(0));
        preview.on('exit', (code) => fail(new Error(`vite preview stopped (code ${code}): is port ${PORT} taken?`)));
    });
    for (const lang of LANGS) {
        // The CSP set aside, for the one style that hides the count's row and the hint
        const context = await browser.newContext({ viewport: OG_SIZE, reducedMotion: 'reduce', bypassCSP: true });
        await context.addInitScript<Theme>(settle, 'midnight');
        const page = await context.newPage();
        await answer(page, { fish: FISH });
        await page.goto(`http://localhost:${PORT}${localizedPath('/', lang)}`);
        await untilDrawn(page, FISH.length);
        await page.addStyleTag({ content: '.intro-fish, .hint { visibility: hidden; }' });
        const path = `public/${ogImage(lang)}`;
        await page.screenshot({ path });
        console.log(`media: ${path}`);
        await context.close();
    }
    const svg = readFileSync('public/favicon.svg').toString('base64');
    for (const { path, size, background } of [
        { path: 'public/apple-touch-icon.png', size: 180, background: THEME_COLORS.midnight },
        { path: 'public/favicon.png', size: 48, background: 'transparent' }
    ]) {
        const icon = await browser.newPage({ viewport: { width: size, height: size } });
        await icon.setContent(
            `<body style="margin:0;background:${background}"><img src="data:image/svg+xml;base64,${svg}" width="${size}" height="${size}" style="display:block"></body>`
        );
        await icon.screenshot({ path, omitBackground: true });
        console.log(`media: ${path}`);
    }
} finally {
    preview.kill();
    await browser.close();
}
