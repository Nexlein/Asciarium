// The 404 page in each language. Vercel answers every unknown address with the English /404.html, status 404, at the
// address that was asked for; `vite preview` cannot, so here the server's own /404.html, with its headers, answers
// such an address with status 404.
import { en } from '../src/i18n/en.ts';
import { fr } from '../src/i18n/fr.ts';
import { expect, statusOf, test } from './fixtures.ts';

test.describe('an unknown address', () => {
    // The browser's own note that the address answered 404 is the only error allowed
    test.use({ allowedErrors: [statusOf(404)] });

    test.beforeEach(async ({ page }) => {
        await page.route(/\/(fr\/)?definitely-missing$/, async (route) => {
            const response = await route.fetch({ url: new URL('/404.html', route.request().url()).href });
            await route.fulfill({ response, status: 404 });
        });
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
