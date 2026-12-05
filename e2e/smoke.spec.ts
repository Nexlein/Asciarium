// What the production headers promise, checked in a browser: Trusted Types turn a string written as HTML into an
// error, and an unknown address answers 404. The pages themselves: pages.spec.ts.
// Not ./fixtures.ts: the Trusted Types test makes the engine report a blocked write, each engine in its own words
import { expect, test } from '@playwright/test';

test('Trusted Types: a string written as HTML throws, so a fish name can never become markup', async ({ page }) => {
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

test('an unknown address is a 404, not the page', async ({ request }) => {
    const response = await request.get('/no-such-page');
    expect(response.status()).toBe(404);
});
