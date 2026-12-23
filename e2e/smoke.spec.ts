// What the production headers promise, checked in a browser: Trusted Types turn a string written as HTML into an
// error, and an unknown address answers 404; crawlers find the sitemap, a shared link its picture, a phone its icon.
// The pages themselves: pages.spec.ts.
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

test('crawlers find the sitemap through robots.txt, and every listed page in it', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(await robots.text()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const locs = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);
    expect(locs).toEqual([`${SITE}/`, `${SITE}/fr/`, `${SITE}/legal.html`, `${SITE}/fr/legal.html`]);
});

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(png: Uint8Array): number[] {
    const view = new DataView(png.buffer, png.byteOffset);
    return [view.getUint32(16), view.getUint32(20)];
}

test('a shared link shows the picture of its language, and a phone keeps the icon on its home screen', async ({
    page,
    request
}) => {
    for (const [path, picture] of [
        ['/', `${SITE}/og-image.png`],
        ['/fr/', `${SITE}/og-image-fr.png`]
    ] as const) {
        await page.goto(path);
        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', picture);
        const served = await request.get(picture.replace(SITE, ''));
        expect(served.headers()['content-type'], picture).toBe('image/png');
        expect(pngSize(await served.body()), picture).toEqual([1200, 630]);
    }
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');
    const served = await request.get('/apple-touch-icon.png');
    expect(served.headers()['content-type']).toBe('image/png');
    expect(pngSize(await served.body())).toEqual([180, 180]);
    await expect(page.locator('link[rel="icon"][type="image/png"]')).toHaveAttribute('href', '/favicon.png');
    const favicon = await request.get('/favicon.png');
    expect(favicon.headers()['content-type']).toBe('image/png');
    expect(pngSize(await favicon.body())).toEqual([48, 48]);
    const security = await request.get('/.well-known/security.txt');
    expect(security.headers()['content-type']).toContain('text/plain');
});
