// The 404 page in each language. Vercel answers every unknown address with the English /404.html, status 404, at the
// address that was asked for; `vite preview` cannot, so the built file is served that way here (route.fulfill).
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test'; // not ./fixtures.ts: the browser logs a 404 answer as a console error
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import vercel from '../vercel.json' with { type: 'json' };

const notFound = readFileSync('dist/404.html');
/** The production CSP, as vite preview serves it (vite.config.ts): the 404 runs under it too. */
const csp = vercel.headers
    .find((rule) => rule.source === '/(.*)')!
    .headers.find((header) => header.key === 'Content-Security-Policy')!
    .value.replace('; upgrade-insecure-requests', '');

test.describe('an unknown address', () => {
    const errors: string[] = [];
    test.beforeEach(async ({ page }) => {
        errors.length = 0;
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        page.on('pageerror', (error) => errors.push(error.message));
        await page.addInitScript(() => {
            document.addEventListener('securitypolicyviolation', (event) => {
                console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
            });
        });
        await page.route(/\/(fr\/)?definitely-missing$/, (route) =>
            route.fulfill({
                status: 404,
                contentType: 'text/html; charset=utf-8',
                headers: { 'Content-Security-Policy': csp },
                body: notFound
            })
        );
    });
    // The browser's own note that the address answered 404 is the only message allowed
    test.afterEach(() => {
        expect(errors.filter((error) => !/status of 404/.test(error))).toEqual([]);
    });

    test('shows the English 404 where it was asked for, and leads back to the tank', async ({ page }) => {
        const response = await page.goto('/definitely-missing');
        expect(response?.headers()['content-security-policy']).toContain("script-src 'self' 'sha256-");
        await expect(page).toHaveURL(/\/definitely-missing$/);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(en.notFound.heading);
        await expect(page.locator('html')).toHaveClass(/\bjs\b/); // the head script ran under the CSP
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
        await page.getByRole('link', { name: en.notFound.home }).click();
        await expect(page).toHaveURL(/:\d+\/$/);
    });

    test('under /fr/ moves to the French 404 page', async ({ page }) => {
        await page.goto('/fr/definitely-missing');
        await expect(page).toHaveURL(/\/fr\/404\.html$/);
        await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(fr.notFound.heading);
        await page.getByRole('link', { name: fr.notFound.home }).click();
        await expect(page).toHaveURL(/\/fr\/$/);
    });

    test.describe('in a French browser', () => {
        test.use({ locale: 'fr-FR' });

        test('stays on the English 404 for an English address: no redirect to /fr/<bad address>', async ({ page }) => {
            await page.goto('/definitely-missing');
            await expect(page).toHaveURL(/\/definitely-missing$/);
            await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        });
    });
});
