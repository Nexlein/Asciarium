// What the production headers promise, checked in a browser: Trusted Types turn a string written as HTML into an
// error, and an unknown address answers 404; crawlers find the sitemap. The pages themselves: pages.spec.ts.
import { SITE } from '../shared/site.ts';
import { expect, test } from './fixtures.ts';

test.describe('Trusted Types', () => {
    // The blocked write is reported, each engine in its own words: Chromium names TrustedHTML, WebKit and the CSP event
    // (fixtures.ts) the require-trusted-types-for directive. Only that is allowed: anything else still fails the test
    test.use({ allowedErrors: [/TrustedHTML|trusted.?types/i] });

    test('a string written as HTML throws, so a fish name can never become markup', async ({ page }) => {
        await page.goto('/');
        const threw = await page.evaluate(() => {
            try {
                document.body.innerHTML = '<b>fish</b>';
                return false;
            } catch (error) {
                return error instanceof TypeError;
            }
        });
        expect(threw).toBe(true);
    });
});

test('an unknown address is a 404, not the page', async ({ request }) => {
    const response = await request.get('/no-such-page');
    expect(response.status()).toBe(404);
});

test('crawlers find the sitemap through robots.txt, and every home in it', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(await robots.text()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const locs = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);
    expect(locs).toEqual([`${SITE}/`, `${SITE}/fr/`]);
});
