// The built page as visitors get it: served with the production headers, it loads with no console error and no CSP
// violation, links home, and Trusted Types turn a string written as HTML into an error.
import { expect, test } from '@playwright/test';

test('the page loads under the production CSP with no console error', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    // Some engines report a blocked resource only through this event: print it, so the console check sees it
    await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
            console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
        });
    });

    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('asciarium');
    await expect(page.getByRole('link', { name: 'nexlein.dev' })).toHaveAttribute('href', 'https://nexlein.dev/');
    expect(errors).toEqual([]);
});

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
