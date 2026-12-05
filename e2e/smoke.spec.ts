// The built page as visitors get it: served with the production headers, it loads with no console error (a CSP
// violation would print one) and links home.
import { expect, test } from '@playwright/test';

test('the page loads under the production CSP with no console error', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('aquarium');
    await expect(page.getByRole('link', { name: 'nexlein.dev' })).toHaveAttribute('href', 'https://nexlein.dev');
    expect(errors).toEqual([]);
});

test('an unknown address is a 404, not the page', async ({ request }) => {
    const response = await request.get('/no-such-page');
    expect(response.status()).toBe(404);
});
